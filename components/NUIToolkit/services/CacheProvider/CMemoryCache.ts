import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../RequestProvider/types'
import { useNuxtApp } from '#app'

// Shared memory for the session scope (Client side)
// Using a module-level variable to persist across class instances like the original implementation
const memoryStorage = new Map<string, ICacheEntry<any>>()

export class CMemoryCache extends ACacheProvider {
	get<T>(key: string, nuxtApp?: any): T | null {
		// Memory cache is primarily for Client Side reuse
		if (import.meta.client) {
			// 1. Check Memory Map
			const entry = memoryStorage.get(key)
			if (entry) {
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					return entry.data as T
				} else {
					memoryStorage.delete(key)
				}
			}

			// 2. Check SSR Payload (Hydration)
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[key] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					// Hydrate Memory Map
					memoryStorage.set(key, payloadEntry)
					return payloadEntry.data
				}
			}

			return null
		}

		// Server: Check SSR Payload (Request Scoped Reuse)
		if (import.meta.server) {
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[key] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					return payloadEntry.data
				}
			}
		}

		return null
	}

	set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): void {
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (import.meta.server) {
			// Write to Payload for hydration
			try {
				const app = nuxtApp || useNuxtApp()
				app.payload.data[key] = entry
			} catch (e) {
				console.warn('Failed to serialise cache entry', e)
			}
		}

		if (import.meta.client) {
			memoryStorage.set(key, entry)
		}
	}
}
