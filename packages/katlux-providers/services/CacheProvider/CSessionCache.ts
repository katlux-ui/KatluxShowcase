import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { CCookieCache } from './CCookieCache'
import { getSSRPayload } from '../hydration'

export class CSessionCache extends ACacheProvider {
	private static instance: CSessionCache | null = null

	public static getInstance(): CSessionCache {
		if (!this.instance) {
			this.instance = new CSessionCache()
		}
		return this.instance
	}

	public static get storage(): Map<string, Map<string, ICacheEntry<any>>> {
		const globalKey = Symbol.for('Katlux_CSessionCache_Storage')
		const _global = globalThis as any
		if (!_global[globalKey]) {
			_global[globalKey] = new Map<string, Map<string, ICacheEntry<any>>>()
		}
		return _global[globalKey]
	}

	public static getSnapshot(): Map<string, Map<string, ICacheEntry<any>>> {
		return this.storage
	}

	public static MAX_SERVER_SESSIONS = 5000

	/**
	 * Purges expired entries across all server sessions synchronously when the storage
	 * exceeds MAX_SERVER_SESSIONS. Avoids persistent background setInterval timers on Node.js/SSR.
	 */
	public static purgeExpiredServerSessions(): void {
		const now = Date.now()
		const prefix = 'cache:'
		const sessionsToDelete: string[] = []

		for (const [sessionId, sessionData] of CSessionCache.storage.entries()) {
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
			CSessionCache.storage.delete(sessionId)
		}

		// If still over the limit, evict the oldest session (FIFO / LRU-style)
		while (CSessionCache.storage.size >= CSessionCache.MAX_SERVER_SESSIONS && CSessionCache.storage.size > 0) {
			const oldestSessionKey = CSessionCache.storage.keys().next().value
			if (oldestSessionKey) {
				CSessionCache.storage.delete(oldestSessionKey)
			} else {
				break
			}
		}
	}

	private sessionIdCache: ACacheProvider | null = null
	private sessionId: string | null = null
	private readonly SESSION_ID_KEY = '_session_id'

	public constructor() {
		super()
		// Use cookie cache for storing sessionId on client via Singleton
		this.sessionIdCache = CCookieCache.getInstance()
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
	 * Get or create sessionId
	 */
	private async getSessionId(context?: any): Promise<string> {
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isServer = typeof window === 'undefined' || !!event || !!context?.ssrContext

		// Guard: server path with no event context cannot isolate per-request.
		// Return a sentinel so callers know to skip any write operations.
		if (isServer && !event) {
			return '__no_session__'
		}

		// 1. If context already has sessionId (from middleware or previous call in this event)
		const contextSessionId = event?.context?.sessionId
		if (contextSessionId) {
			return contextSessionId
		}

		// 2. On client ONLY, use in-memory this.sessionId
		if (!isServer && this.sessionId) {
			return this.sessionId
		}

		// 3. Try to get existing sessionId from _session_id cookie directly
		let existingId: string | null = null
		if (isServer && event) {
			const req = event.node?.req || event.req
			const cookieHeader = req?.headers?.cookie || ''
			const match = cookieHeader.match(/(?:^|; )_session_id=([^;]*)/)
			if (match) existingId = decodeURIComponent(match[1])
		} else if (!isServer && typeof document !== 'undefined') {
			const match = document.cookie.match(/(?:^|; )_session_id=([^;]*)/)
			if (match) existingId = decodeURIComponent(match[1])
		}

		if (!existingId && this.sessionIdCache) {
			existingId = await this.sessionIdCache.get<string>(this.SESSION_ID_KEY, context)
		}

		if (existingId) {
			if (isServer) {
				if (event) {
					if (!event.context) event.context = {}
					event.context.sessionId = existingId
				}
			} else {
				this.sessionId = existingId
			}
			return existingId
		}

		// 4. Generate new sessionId
		const newId = this.generateSessionId()
		if (isServer) {
			if (event) {
				if (!event.context) event.context = {}
				event.context.sessionId = newId
			}
		} else {
			this.sessionId = newId
			if (typeof document !== 'undefined') {
				document.cookie = `_session_id=${encodeURIComponent(newId)}; path=/; max-age=31536000; SameSite=Lax`
			}
		}

		// Store in cookie (1 year lifetime)
		if (this.sessionIdCache) {
			await this.sessionIdCache.set(this.SESSION_ID_KEY, newId, 365 * 24 * 60 * 60 * 1000, context)
		}

		return newId
	}

	async getKeyList(context?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isServer = (typeof window === 'undefined') || !!event || !!context?.ssrContext

		// Server: Use session storage (Map)
		if (isServer) {
			const sessionId = await this.getSessionId(context)
			const sessionData = CSessionCache.storage.get(sessionId)
			if (!sessionData) {
				return []
			}

			return Array.from(sessionData.keys())
				.filter(key => key.startsWith(prefix))
				.map(key => key.substring(prefix.length))
		}

		// Client: Use browser sessionStorage
		if ((typeof window !== 'undefined') && typeof sessionStorage !== 'undefined') {
			return Object.keys(sessionStorage)
				.filter(key => key.startsWith(prefix))
				.map(key => key.substring(prefix.length))
		}

		return []
	}

	async get<T>(key: string, context?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isServer = (typeof window === 'undefined') || !!event || !!context?.ssrContext

		// Server: Retrieve from session storage (Map)
		if (isServer) {
			const sessionId = await this.getSessionId(context)
			const sessionData = CSessionCache.storage.get(sessionId)
			if (!sessionData) {
				return null
			}

			const entry = sessionData.get(prefixedKey)
			if (!entry) {
				return null
			}

			// Check expiration
			if (Date.now() - entry.timestamp <= entry.lifetime) {
				return entry.data as T
			} else {
				// Remove expired entry
				sessionData.delete(prefixedKey)
				return null
			}
		}

		// Client: Use browser sessionStorage
		if ((typeof window !== 'undefined') && typeof sessionStorage !== 'undefined') {
			try {
				const stored = sessionStorage.getItem(prefixedKey)
				if (stored) {
					const entry: ICacheEntry<T> = JSON.parse(stored)
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						return entry.data as T
					} else {
						sessionStorage.removeItem(prefixedKey)
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache parse error for key: ' + key, e)
			}

			// Check SSR Payload as fallback/hydration
			try {
				const payloadData = getSSRPayload(context)
				if (payloadData && payloadData[prefixedKey]) {
					const entry = payloadData[prefixedKey] as ICacheEntry<T>
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						// Hydrate into sessionStorage
						window.sessionStorage.setItem(prefixedKey, JSON.stringify(entry))
						return entry.data
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache SSR payload fallback error for key: ' + key, e)
			}

			return null
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isServer = (typeof window === 'undefined') || !!event || !!context?.ssrContext

		// Server: Store in session storage (Map) AND Payload for hydration
		if (isServer) {
			try {
				const sessionId = await this.getSessionId(context)

				// Skip writes when there's no stable session to associate with.
				// Orphaned entries (one per write, never evicted) would leak memory.
				if (sessionId === '__no_session__') return

				// 1. Session Storage (server-side Map — isolated per sessionId)
				if (CSessionCache.storage.size >= CSessionCache.MAX_SERVER_SESSIONS) {
					CSessionCache.purgeExpiredServerSessions()
				}
				let sessionData = CSessionCache.storage.get(sessionId)
				if (!sessionData) {
					sessionData = new Map<string, ICacheEntry<any>>()
					CSessionCache.storage.set(sessionId, sessionData)
				}
				sessionData.set(prefixedKey, entry)
				// NOTE: Intentionally NOT writing to context.payload here.
				// Session cache is server-side only — embedding entries into the SSR
				// payload would serialise auth-derived cache keys into the HTML,
				// making httpOnly cookie values JS-readable after client hydration.
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache server session storage error for key: ' + key, e)
			}
			return
		}

		// Client: Store in browser sessionStorage
		if ((typeof window !== 'undefined') && typeof sessionStorage !== 'undefined') {
			try {
				sessionStorage.setItem(prefixedKey, JSON.stringify(entry))
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache sessionStorage setItem error (possible quota exceeded) for key: ' + key, e)
			}
		}
	}

	async remove(key: string, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isServer = (typeof window === 'undefined') || !!event || !!context?.ssrContext

		if (isServer) {
			try {
				// 1. Session storage
				const sessionId = await this.getSessionId(context)
				const sessionData = CSessionCache.storage.get(sessionId)
				if (sessionData) {
					sessionData.delete(prefixedKey)
				}

				// 2. Payload cleanup
				if (context) {
					const payload = context.payload?.data || context.ssrContext?.payload?.data
					if (payload && payload[prefixedKey]) {
						delete payload[prefixedKey]
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache remove error on server for key: ' + key, e)
			}
			return
		}

		if ((typeof window !== 'undefined') && typeof sessionStorage !== 'undefined') {
			sessionStorage.removeItem(prefixedKey)
		}
	}

	async removeByPrefix(prefix: string, context?: any): Promise<void> {
		const fullPrefix = 'cache:' + prefix

		// Client: Iterate sessionStorage
		if ((typeof window !== 'undefined')) {
			const keysToDelete: string[] = []
			for (let i = 0; i < sessionStorage.length; i++) {
				const key = sessionStorage.key(i)
				if (key && key.startsWith(fullPrefix)) {
					keysToDelete.push(key)
				}
			}
			for (const key of keysToDelete) {
				sessionStorage.removeItem(key)
			}
		}

		// Server: Iterate session map
		if ((typeof window === 'undefined')) {
			try {
				const sessionId = await this.getSessionId(context)
				const sessionData = CSessionCache.storage.get(sessionId)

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
				if (context) {
					const payload = context.payload?.data || context.ssrContext?.payload?.data
					if (payload) {
						for (const key in payload) {
							if (key.startsWith(fullPrefix)) {
								delete payload[key]
							}
						}
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache removeByPrefix error on server for prefix: ' + prefix, e)
			}
		}
	}

	async getRemainingTime(key: string, context?: any): Promise<number | null> {
		const prefixedKey = 'cache:' + key

		if ((typeof window !== 'undefined')) {
			const entryStr = sessionStorage.getItem(prefixedKey)
			if (!entryStr) return null
			try {
				const entry: ICacheEntry<any> = JSON.parse(entryStr)
				return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
			} catch (e) {
				console.warn('[Katlux Cache] CSessionCache getRemainingTime parse error for key: ' + key, e)
				return null
			}
		}

		if ((typeof window === 'undefined')) {
			const sessionId = await this.getSessionId(context)
			const sessionData = CSessionCache.storage.get(sessionId)
			if (!sessionData) return null

			const entry = sessionData.get(prefixedKey)
			if (!entry) return null

			return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		const prefix = 'cache:'
		const now = Date.now()

		if ((typeof window !== 'undefined')) {
			const keysToDelete: string[] = []
			for (let i = 0; i < sessionStorage.length; i++) {
				const key = sessionStorage.key(i)
				if (key && key.startsWith(prefix)) {
					const stored = sessionStorage.getItem(key)
					if (stored) {
						try {
							const entry: ICacheEntry<any> = JSON.parse(stored)
							if (now - entry.timestamp > entry.lifetime) {
								keysToDelete.push(key)
							}
						} catch (e) {
							console.warn('[Katlux Cache] CSessionCache cleanupExpired parse error for key: ' + key, e)
							keysToDelete.push(key)
						}
					}
				}
			}
			for (const key of keysToDelete) {
				sessionStorage.removeItem(key)
			}
		}

		if ((typeof window === 'undefined') || CSessionCache.storage.size > 0) {
			const sessionsToDelete: string[] = []

			// Iterate through all sessions
			for (const [sessionId, sessionData] of CSessionCache.storage.entries()) {
				const keysToDelete: string[] = []

				// Check each entry in the session
				for (const [key, entry] of sessionData.entries()) {
					// Only cleanup entries for this cache key
					if (key.startsWith(prefix)) {
						if (now - entry.timestamp > entry.lifetime) {
							keysToDelete.push(key)
						}
					}
				}

				// Remove expired entries
				for (const key of keysToDelete) {
					sessionData.delete(key)
				}

				// If session is empty, mark for deletion
				if (sessionData.size === 0) {
					sessionsToDelete.push(sessionId)
				}
			}

			// Remove empty sessions
			for (const sessionId of sessionsToDelete) {
				CSessionCache.storage.delete(sessionId)
			}
		}
	}
}
