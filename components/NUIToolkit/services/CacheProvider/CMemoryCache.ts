import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { useNuxtApp } from '#app'

// Shared memory for the session scope (Client side)
// Using a module-level variable to persist across class instances like the original implementation
const memoryStorage = new Map<string, ICacheEntry<any>>()

export class CMemoryCache extends ACacheProvider {
	public storage = memoryStorage

	constructor() {
		super()
		if (import.meta.client && memoryStorage.size === 0) {
			try {
				const nuxtApp = useNuxtApp()
				const payloadData = nuxtApp.payload.data

				// Iterate over payload to find potential cache entries
				for (const key in payloadData) {
					// Only process keys associated with this cacheKey (or all? Ideally we only care about ours but memory cache is shared global)
					// Let's just hydrate everything into memoryStorage as before, but when accessing we use prefixed keys.
					// Actually, payload keys will now be prefixed.
					const value = payloadData[key]
					// Check if it matches ICacheEntry shape (duck typing)
					if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
						// Double check it's likely our cache entry
						if (typeof (value as any).lifetime === 'number') {
							memoryStorage.set(key, value as ICacheEntry<any>)
						}
					}
				}
			} catch (e) {
				// useNuxtApp might fail if called outside of context, though constructor usually runs within setup
				console.warn('Silent hydration failed', e)
			}
		}
	}
	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		return Array.from(memoryStorage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}
	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		// Memory cache is primarily for Client Side reuse
		if (import.meta.client) {
			// 1. Check Memory Map
			const entry = memoryStorage.get(prefixedKey)
			if (entry) {
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					return entry.data as T
				} else {
					memoryStorage.delete(prefixedKey)
				}
			}

			// 2. Check SSR Payload (Hydration)
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					// Hydrate Memory Map
					memoryStorage.set(prefixedKey, payloadEntry)
					return payloadEntry.data
				}
			}

			return null
		}

		// Server: Check SSR Payload (Request Scoped Reuse)
		if (import.meta.server) {
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					return payloadEntry.data
				}
			}
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (import.meta.server) {
			// Write to Payload for hydration
			try {
				const app = nuxtApp || useNuxtApp()
				app.payload.data[prefixedKey] = entry
			} catch (e) {
				console.warn('Failed to serialise cache entry', e)
			}
		}

		if (import.meta.client) {
			memoryStorage.set(prefixedKey, entry)
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		const prefixedKey = 'cache:' + key
		const entry = memoryStorage.get(prefixedKey)
		if (!entry) return null
		return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
	}

	async cleanupExpired(): Promise<void> {
		const prefix = 'cache:'
		const now = Date.now()
		const keysToDelete: string[] = []

		for (const [key, entry] of memoryStorage.entries()) {
			if (key.startsWith(prefix)) {
				if (now - entry.timestamp > entry.lifetime) {
					keysToDelete.push(key)
				}
			}
		}

		for (const key of keysToDelete) {
			memoryStorage.delete(key)
		}
	}

}
