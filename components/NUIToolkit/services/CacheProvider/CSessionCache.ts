import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { CCookieCache } from './CCookieCache'

// Server-side session storage: Map<sessionId, Map<key, ICacheEntry>>
const sessionStorage = new Map<string, Map<string, ICacheEntry<any>>>()

export class CSessionCache extends ACacheProvider {
	private sessionIdCache: CCookieCache
	private sessionId: string | null = null
	private readonly SESSION_ID_KEY = '_session_id'

	constructor(cacheKey: string) {
		super(cacheKey)
		// Use cookie cache for storing sessionId on client
		this.sessionIdCache = new CCookieCache('session')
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
	 * Get or create sessionId
	 */
	private async getSessionId(nuxtApp?: any): Promise<string> {
		if (this.sessionId) {
			return this.sessionId
		}

		// Try to get existing sessionId from cookie
		const existingId = await this.sessionIdCache.get<string>(this.SESSION_ID_KEY, nuxtApp)

		if (existingId) {
			this.sessionId = existingId
			return existingId
		}

		// Generate new sessionId
		const newId = this.generateSessionId()
		this.sessionId = newId

		// Store in cookie (1 year lifetime by default)
		await this.sessionIdCache.set(this.SESSION_ID_KEY, newId, 365 * 24 * 60 * 60 * 1000, nuxtApp)

		return newId
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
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

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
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
