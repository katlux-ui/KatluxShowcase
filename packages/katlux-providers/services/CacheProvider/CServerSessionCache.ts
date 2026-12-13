import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { CCookieCache } from './CCookieCache'
import { asCacheContext, extractCacheEvent, extractCachePayloadData } from './cacheContextHelpers'

type TSessionStorageMap = Map<string, Map<string, ICacheEntry<unknown>>>

export class CServerSessionCache extends ACacheProvider {
	private static instance: CServerSessionCache | null = null

	public static getInstance(): CServerSessionCache {
		if (!this.instance) {
			this.instance = new CServerSessionCache()
		}
		return this.instance
	}

	public static get storage(): TSessionStorageMap {
		const globalKey = Symbol.for('Katlux_CServerSessionCache_Storage')
		const _global = globalThis as typeof globalThis & Record<symbol, TSessionStorageMap | undefined>
		if (!_global[globalKey]) {
			_global[globalKey] = new Map<string, Map<string, ICacheEntry<unknown>>>()
		}
		return _global[globalKey]!
	}

	public static getSnapshot(): TSessionStorageMap {
		return this.storage
	}

	public static MAX_SERVER_SESSIONS = 5000
	public static MAX_ENTRIES_PER_SESSION = 500
	public static CLEANUP_INTERVAL_OPS = 100
	private static _opCounter = 0

	/**
	 * Purges expired entries across server sessions.
	 * Can be run in bounded batches (maxSessionsToCheck) to prevent blocking the event loop.
	 */
	public static purgeExpiredServerSessions(maxSessionsToCheck?: number): void {
		const now = Date.now()
		const prefix = 'cache:'
		const sessionsToDelete: string[] = []
		let checked = 0

		for (const [sessionId, sessionData] of CServerSessionCache.storage.entries()) {
			if (maxSessionsToCheck !== undefined && checked >= maxSessionsToCheck) break
			checked++

			const keysToDelete: string[] = []
			for (const [key, entry] of sessionData.entries()) {
				if (key.startsWith(prefix) && (now - entry.timestamp > entry.lifetime)) {
					keysToDelete.push(key)
				}
			}
			for (const key of keysToDelete) {
				sessionData.delete(key)
			}
			if (sessionData.size === 0) {
				sessionsToDelete.push(sessionId)
			}
		}

		for (const sessionId of sessionsToDelete) {
			CServerSessionCache.storage.delete(sessionId)
		}

		// If still over the limit, evict the true least-recently-used session (LRU order)
		while (CServerSessionCache.storage.size >= CServerSessionCache.MAX_SERVER_SESSIONS && CServerSessionCache.storage.size > 0) {
			const oldestSessionKey = CServerSessionCache.storage.keys().next().value
			if (oldestSessionKey) {
				CServerSessionCache.storage.delete(oldestSessionKey)
			} else {
				break
			}
		}
	}

	private sessionIdCache: ACacheProvider | null = null
	private readonly SESSION_ID_KEY = '_session_id'

	public constructor() {
		super()
		// Use cookie cache for storing sessionId on client via Singleton
		this.sessionIdCache = CCookieCache.getInstance()
		this.runInitialCleanup('CServerSessionCache')
	}

	/**
	 * Generate a UUID v4 sessionId
	 */
	private generateSessionId(): string {
		if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
			return crypto.randomUUID()
		}
		if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
			const bytes = new Uint8Array(16)
			crypto.getRandomValues(bytes)
			bytes[6] = (bytes[6] & 0x0f) | 0x40
			bytes[8] = (bytes[8] & 0x3f) | 0x80
			const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
			return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
		}
		return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
			const r = (Math.random() * 16) | 0
			const v = c === 'x' ? r : ((r & 0x3) | 0x8)
			return v.toString(16)
		})
	}

	/**
	 * Get or create sessionId — server-only path.
	 * Returns '__no_session__' sentinel when no isolatable H3 event context is available.
	 */
	private async getSessionId(context?: unknown): Promise<string> {
		if (typeof context === 'string' && context.length > 0) {
			return context
		}
		const ctx = asCacheContext(context)
		if (ctx?.sessionId && typeof ctx.sessionId === 'string') {
			return ctx.sessionId
		}
		const event = extractCacheEvent(context)

		// Guard: server path with no event context cannot isolate per-request.
		// Return a sentinel so callers know to skip any write operations.
		if (!event) {
			return '__no_session__'
		}

		// 1. If context already has sessionId (from middleware or previous call in this event)
		const contextSessionId = event.context?.sessionId as string | undefined
		if (contextSessionId) {
			return contextSessionId
		}

		// 2. Try to get existing sessionId from _session_id cookie directly
		let existingId: string | null = null
		const req = event.node?.req || (event as { req?: { headers?: { cookie?: string } } }).req
		const cookieHeader = (req?.headers?.cookie as string | undefined) || ''
		const match = cookieHeader.match(/(?:^|; )_session_id=([^;]*)/)
		if (match) existingId = decodeURIComponent(match[1])

		if (!existingId && this.sessionIdCache) {
			existingId = await this.sessionIdCache.get<string>(this.SESSION_ID_KEY, context)
		}

		if (existingId) {
			if (!event.context) event.context = {}
			event.context.sessionId = existingId
			return existingId
		}

		// 3. Generate new sessionId
		const newId = this.generateSessionId()
		if (!event.context) event.context = {}
		event.context.sessionId = newId

		// Store in cookie (1 year lifetime)
		if (this.sessionIdCache) {
			await this.sessionIdCache.set(this.SESSION_ID_KEY, newId, 365 * 24 * 60 * 60 * 1000, context)
		}

		return newId
	}

	async getKeyList(context?: unknown): Promise<Array<string>> {
		const prefix = 'cache:'
		const sessionId = await this.getSessionId(context)
		const sessionData = CServerSessionCache.storage.get(sessionId)
		if (!sessionData) {
			return []
		}

		return Array.from(sessionData.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		const prefixedKey = 'cache:' + key
		const sessionId = await this.getSessionId(context)
		const sessionData = CServerSessionCache.storage.get(sessionId)
		if (!sessionData) {
			return null
		}

		// Refresh session recency in storage (true LRU)
		CServerSessionCache.storage.delete(sessionId)
		CServerSessionCache.storage.set(sessionId, sessionData)

		const entry = sessionData.get(prefixedKey)
		if (!entry) {
			return null
		}

		// Lazy TTL eviction on read
		if (Date.now() - entry.timestamp <= entry.lifetime) {
			return entry.data as T
		} else {
			sessionData.delete(prefixedKey)
			return null
		}
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		try {
			const sessionId = await this.getSessionId(context)

			// Skip writes when there's no stable session to associate with.
			// Orphaned entries (one per write, never evicted) would leak memory.
			if (sessionId === '__no_session__') return

			// Periodic budgeted sweep & capacity check
			CServerSessionCache._opCounter++
			if (CServerSessionCache._opCounter >= CServerSessionCache.CLEANUP_INTERVAL_OPS) {
				CServerSessionCache._opCounter = 0
				CServerSessionCache.purgeExpiredServerSessions(50)
			} else if (CServerSessionCache.storage.size >= CServerSessionCache.MAX_SERVER_SESSIONS) {
				CServerSessionCache.purgeExpiredServerSessions(50)
				
				// Fallback if still at capacity
				if (CServerSessionCache.storage.size >= CServerSessionCache.MAX_SERVER_SESSIONS) {
					const oldestKey = CServerSessionCache.storage.keys().next().value
					if (oldestKey !== undefined) CServerSessionCache.storage.delete(oldestKey)
				}
			}

			let sessionData = CServerSessionCache.storage.get(sessionId)
			if (sessionData) {
				// Refresh session recency
				CServerSessionCache.storage.delete(sessionId)
			} else {
				sessionData = new Map<string, ICacheEntry<unknown>>()
			}
			CServerSessionCache.storage.set(sessionId, sessionData)

			// Enforce per-session entry limit (evict oldest entry in this session)
			if (sessionData.has(prefixedKey)) {
				sessionData.delete(prefixedKey)
			} else if (sessionData.size >= CServerSessionCache.MAX_ENTRIES_PER_SESSION) {
				const oldestKey = sessionData.keys().next().value
				if (oldestKey !== undefined) sessionData.delete(oldestKey)
			}

			sessionData.set(prefixedKey, entry)
			// NOTE: Intentionally NOT writing to context.payload.
			// Server session cache is server-side only — embedding entries into the SSR
			// payload would serialise auth-derived cache keys into the HTML,
			// making httpOnly cookie values JS-readable after client hydration.
		} catch (e) {
			console.warn('[Katlux Cache] CServerSessionCache server session storage error for key: ' + key, e)
		}
	}

	async remove(key: string, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key

		try {
			const sessionId = await this.getSessionId(context)
			const sessionData = CServerSessionCache.storage.get(sessionId)
			if (sessionData) {
				sessionData.delete(prefixedKey)
			}

			// Payload cleanup (no-op for server session cache, but kept for interface parity)
			if (context) {
				const payload = extractCachePayloadData(context)
				if (payload && payload[prefixedKey]) {
					Reflect.deleteProperty(payload, prefixedKey)
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CServerSessionCache remove error for key: ' + key, e)
		}
	}

	async removeByPrefix(prefix: string, context?: unknown): Promise<void> {
		const fullPrefix = 'cache:' + prefix

		try {
			const ctx = asCacheContext(context)
			if (context === true || ctx?.allSessions === true) {
				// Explicit global opt-in: Invalidation across all active server sessions
				for (const sessionData of CServerSessionCache.storage.values()) {
					const keysToDelete: string[] = []
					for (const key of sessionData.keys()) {
						if (key.startsWith(fullPrefix)) {
							keysToDelete.push(key)
						}
					}
					for (const key of keysToDelete) {
						sessionData.delete(key)
					}
				}
				return
			}

			const sessionId = await this.getSessionId(context)
			if (!sessionId || sessionId === '__no_session__') {
				console.warn('[Katlux Cache] CServerSessionCache.removeByPrefix called without session context; skipping invalidation to prevent cross-session cache purge. Provide event context or pass { allSessions: true } for global invalidation.')
				return
			}

			const sessionData = CServerSessionCache.storage.get(sessionId)

			if (sessionData) {
				const keysToDelete: string[] = []
				for (const key of sessionData.keys()) {
					if (key.startsWith(fullPrefix)) {
						keysToDelete.push(key)
					}
				}
				for (const key of keysToDelete) {
					sessionData.delete(key)
				}
			}

			// Payload cleanup
			if (ctx) {
				const payload = extractCachePayloadData(ctx)
				if (payload) {
					for (const key in payload) {
						if (key.startsWith(fullPrefix)) {
							Reflect.deleteProperty(payload, key)
						}
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CServerSessionCache removeByPrefix error for prefix: ' + prefix, e)
		}
	}

	async getRemainingTime(key: string, context?: unknown): Promise<number | null> {
		const prefixedKey = 'cache:' + key
		const sessionId = await this.getSessionId(context)
		const sessionData = CServerSessionCache.storage.get(sessionId)
		if (!sessionData) return null

		const entry = sessionData.get(prefixedKey)
		if (!entry) return null

		return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
	}

	async cleanupExpired(): Promise<void> {
		const prefix = 'cache:'
		const now = Date.now()
		const sessionsToDelete: string[] = []

		for (const [sessionId, sessionData] of CServerSessionCache.storage.entries()) {
			const keysToDelete: string[] = []

			for (const [key, entry] of sessionData.entries()) {
				if (key.startsWith(prefix)) {
					if (now - entry.timestamp > entry.lifetime) {
						keysToDelete.push(key)
					}
				}
			}

			for (const key of keysToDelete) {
				sessionData.delete(key)
			}

			if (sessionData.size === 0) {
				sessionsToDelete.push(sessionId)
			}
		}

		for (const sessionId of sessionsToDelete) {
			CServerSessionCache.storage.delete(sessionId)
		}
	}
}
