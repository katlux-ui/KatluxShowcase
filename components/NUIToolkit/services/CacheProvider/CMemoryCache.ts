import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../RequestProvider/types'
import { useNuxtApp } from '#app'

// Shared memory for the session scope (Client side)
// Using a module-level variable to persist across class instances like the original implementation
const memoryStorage = new Map<string, ICacheEntry<any>>()

export class CMemoryCache extends ACacheProvider {
	get<T>(key: string): T | null {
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
			const nuxtApp = useNuxtApp()
			const payloadEntry = nuxtApp.payload.data[key] as ICacheEntry<T>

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
			const nuxtApp = useNuxtApp()
			const payloadEntry = nuxtApp.payload.data[key] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					return payloadEntry.data
				}
			}
		}

		return null
	}

	set<T>(key: string, data: T, lifetime: number): void {
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (import.meta.server) {
			// Write to Payload for hydration
			const nuxtApp = useNuxtApp()
			nuxtApp.payload.data[key] = entry
		}

		if (import.meta.client) {
			memoryStorage.set(key, entry)
		}
	}
}
