import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getSSRPayload } from '../hydration'
import { extractCachePayloadData } from './cacheContextHelpers'

/**
 * CBrowserSessionCache — client-side tab-lifetime cache backed by window.sessionStorage.
 *
 * - Server-side: all write operations store only into the SSR context payload for hydration
 *   transfer to the client. No server memory is allocated.
 * - Client-side: reads and writes use window.sessionStorage exclusively.
 * - Hydration: on the first client-side get() miss, checks the SSR payload and promotes
 *   the entry into sessionStorage for subsequent reads.
 *
 * Storage key prefix: 'bscache:' (distinct from the server session 'cache:' prefix)
 */
export class CBrowserSessionCache extends ACacheProvider {
	private static instance: CBrowserSessionCache | null = null

	public static getInstance(): CBrowserSessionCache {
		if (!this.instance) {
			this.instance = new CBrowserSessionCache()
		}
		return this.instance
	}

	private readonly PREFIX = 'bscache:'

	public constructor() {
		super()
		if (typeof window !== 'undefined') {
			this.runInitialCleanup('CBrowserSessionCache')
		}
	}

	async getKeyList(_context?: unknown): Promise<string[]> {
		// Server: no browser session keys to enumerate
		if (typeof window === 'undefined') return []

		return Object.keys(sessionStorage)
			.filter(key => key.startsWith(this.PREFIX))
			.map(key => key.substring(this.PREFIX.length))
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		// Server: no read — data is only transferred via SSR payload
		if (typeof window === 'undefined') return null

		const prefixedKey = this.PREFIX + key

		// 1. Try sessionStorage first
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
			console.warn('[Katlux Cache] CBrowserSessionCache parse error for key: ' + key, e)
		}

		// 2. Hydration fallback: check SSR payload and promote to sessionStorage
		try {
			const payloadData = getSSRPayload(context)
			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					// Promote into sessionStorage for subsequent reads
					window.sessionStorage.setItem(prefixedKey, JSON.stringify(entry))
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CBrowserSessionCache SSR payload hydration error for key: ' + key, e)
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		const prefixedKey = this.PREFIX + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		// Server: write only into SSR payload for hydration — no server-side memory allocation
		if (typeof window === 'undefined') {
			try {
				const payload = extractCachePayloadData(context)
				if (payload) {
					payload[prefixedKey] = entry
				}
			} catch (e) {
				console.warn('[Katlux Cache] CBrowserSessionCache SSR payload write error for key: ' + key, e)
			}
			return
		}

		// Client: write to sessionStorage
		try {
			sessionStorage.setItem(prefixedKey, JSON.stringify(entry))
		} catch (e) {
			console.warn('[Katlux Cache] CBrowserSessionCache sessionStorage setItem error (possible quota exceeded) for key: ' + key, e)
		}
	}

	async remove(key: string, _context?: unknown): Promise<void> {
		if (typeof window === 'undefined') return

		sessionStorage.removeItem(this.PREFIX + key)
	}

	async removeByPrefix(prefix: string, _context?: unknown): Promise<void> {
		if (typeof window === 'undefined') return

		const fullPrefix = this.PREFIX + prefix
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

	async getRemainingTime(key: string, _context?: unknown): Promise<number | null> {
		if (typeof window === 'undefined') return null

		const stored = sessionStorage.getItem(this.PREFIX + key)
		if (!stored) return null
		try {
			const entry: ICacheEntry<unknown> = JSON.parse(stored)
			return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
		} catch (e) {
			console.warn('[Katlux Cache] CBrowserSessionCache getRemainingTime parse error for key: ' + key, e)
			return null
		}
	}

	async cleanupExpired(_context?: unknown): Promise<void> {
		if (typeof window === 'undefined') return

		const now = Date.now()
		const keysToDelete: string[] = []
		for (let i = 0; i < sessionStorage.length; i++) {
			const key = sessionStorage.key(i)
			if (key && key.startsWith(this.PREFIX)) {
				const stored = sessionStorage.getItem(key)
				if (stored) {
					try {
						const entry: ICacheEntry<unknown> = JSON.parse(stored)
						if (now - entry.timestamp > entry.lifetime) {
							keysToDelete.push(key)
						}
					} catch (e) {
						console.warn('[Katlux Cache] CBrowserSessionCache cleanupExpired parse error for key: ' + key, e)
						keysToDelete.push(key)
					}
				}
			}
		}
		for (const key of keysToDelete) {
			sessionStorage.removeItem(key)
		}
	}
}
