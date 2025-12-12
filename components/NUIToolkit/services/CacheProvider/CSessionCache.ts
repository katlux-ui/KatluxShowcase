import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { CCookieCache } from './CCookieCache'

// Server-side session storage: Map<sessionId, Map<key, ICacheEntry>>
const sessionStorage = new Map<string, Map<string, ICacheEntry<any>>>()

export class CSessionCache extends ACacheProvider {
	// Static sessionIdCache shared across all instances
	private static sessionIdCache: CCookieCache = new CCookieCache('session')
	private static sessionId: string | null = null
	private static sessionIdPromise: Promise<string> | null = null // Lock for parallel requests
	private readonly SESSION_ID_KEY = '_session_id'

	constructor(cacheKey: string) {
		super(cacheKey)
	}

	/**
	 * Generate a UUID v4 sessionId
	 */
	private generateSessionId(): string {
		return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
			const r = Math.random() * 16 | 0
			const v = c === 'x' ? r : (r & 0x3 | 0x8)
			return v.toString(16)
		})
	}

	/**
	 * Get or create sessionId with promise-based locking for parallel requests
	 */
	private async getSessionId(nuxtApp?: any): Promise<string> {
		const startTime = Date.now()

		// If sessionId already exists, return it immediately
		if (CSessionCache.sessionId) {
			console.log(`[SessionCache] Using existing sessionId: ${CSessionCache.sessionId} (${Date.now() - startTime}ms)`)
			return CSessionCache.sessionId
		}

		// If another request is already fetching sessionId, wait for it
		if (CSessionCache.sessionIdPromise) {
			console.log("[SessionCache] Waiting for parallel sessionId retrieval...")
			const result = await CSessionCache.sessionIdPromise
			console.log(`[SessionCache] Parallel wait completed (${Date.now() - startTime}ms)`)
			return result
		}

		// Start sessionId retrieval and store the promise
		console.log("[SessionCache] Starting sessionId retrieval...")
		CSessionCache.sessionIdPromise = (async () => {
			try {
				const cookieStartTime = Date.now()
				// Try to get existing sessionId from cookie
				const existingId = await CSessionCache.sessionIdCache.get<string>(this.SESSION_ID_KEY, nuxtApp)
				console.log(`[SessionCache] Cookie check completed in ${Date.now() - cookieStartTime}ms`)

				if (existingId) {
					console.log(`[SessionCache] Retrieved sessionId from cookie: ${existingId} (total: ${Date.now() - startTime}ms)`)
					CSessionCache.sessionId = existingId
					return existingId
				}

				// Generate new sessionId
				const newId = this.generateSessionId()
				CSessionCache.sessionId = newId
				console.log(`[SessionCache] Generated NEW sessionId: ${newId}`)

				// Store in cookie (1 year lifetime by default)
				const setStartTime = Date.now()
				await CSessionCache.sessionIdCache.set(this.SESSION_ID_KEY, newId, 365 * 24 * 60 * 60 * 1000, nuxtApp)
				console.log(`[SessionCache] Cookie set completed in ${Date.now() - setStartTime}ms (total: ${Date.now() - startTime}ms)`)

				return newId
			} finally {
				// Clear the promise lock once complete
				CSessionCache.sessionIdPromise = null
			}
		})()

		return await CSessionCache.sessionIdPromise
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const startTime = Date.now()

		// Client: Data is NOT available on client side
		if (import.meta.client) {
			return null
		}

		// Server: Retrieve from session storage
		if (import.meta.server) {
			const sessionId = await this.getSessionId(nuxtApp)
			const prefixedKey = this.getPrefixedKey(key)

			const sessionData = sessionStorage.get(sessionId)
			if (!sessionData) {
				console.log(`[SessionCache] MISS - No session data for sessionId: ${sessionId} (${Date.now() - startTime}ms)`)
				return null
			}

			const entry = sessionData.get(prefixedKey)
			if (!entry) {
				console.log(`[SessionCache] MISS - No entry for key: ${prefixedKey} (${Date.now() - startTime}ms)`)
				return null
			}

			// Check expiration
			if (Date.now() - entry.timestamp <= entry.lifetime) {
				console.log(`[SessionCache] HIT - Retrieved data for key: ${prefixedKey} (${Date.now() - startTime}ms)`)
				return entry.data as T
			} else {
				// Remove expired entry
				console.log(`[SessionCache] EXPIRED - Removing key: ${prefixedKey} (${Date.now() - startTime}ms)`)
				sessionData.delete(prefixedKey)
				return null
			}
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		const startTime = Date.now()

		// Client: No-op (data not stored on client)
		if (import.meta.client) {
			return
		}

		// Server: Store in session storage
		if (import.meta.server) {
			const sessionId = await this.getSessionId(nuxtApp)
			const prefixedKey = this.getPrefixedKey(key)

			const entry: ICacheEntry<T> = {
				data,
				timestamp: Date.now(),
				lifetime
			}

			// Get or create session data map
			let sessionData = sessionStorage.get(sessionId)
			if (!sessionData) {
				sessionData = new Map<string, ICacheEntry<any>>()
				sessionStorage.set(sessionId, sessionData)
			}

			sessionData.set(prefixedKey, entry)
			console.log(`[SessionCache] SET - Stored data for key: ${prefixedKey}, sessionId: ${sessionId} (${Date.now() - startTime}ms)`)
		}
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.server) {
			const now = Date.now()
			const sessionsToDelete: string[] = []

			// Iterate through all sessions
			for (const [sessionId, sessionData] of sessionStorage.entries()) {
				const keysToDelete: string[] = []
				const prefix = `${this.cacheKey}:`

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
				sessionStorage.delete(sessionId)
			}
		}
	}
}
