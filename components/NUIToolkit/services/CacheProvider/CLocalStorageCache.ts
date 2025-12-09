import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../RequestProvider/types'
import { useNuxtApp } from '#app' // Added this import for useNuxtApp

export class CLocalStorageCache extends ACacheProvider {
	public type = 'LocalStorage'
	get<T>(key: string, nuxtApp?: any): T | null {
		if (import.meta.client) {
			try {
				// 1. Check LocalStorage
				const stored = localStorage.getItem(key)
				if (stored) {
					const entry: ICacheEntry<T> = JSON.parse(stored)
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						return entry.data
					} else {
						localStorage.removeItem(key)
					}
				}

				// 2. Check SSR Payload (Hydration)
				const app = nuxtApp || useNuxtApp()
				const payloadEntry = app.payload.data[key] as ICacheEntry<T>

				if (payloadEntry) {
					// Validate lifetime even for payload (though usually fresh)
					if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
						// Save to LocalStorage for future use
						localStorage.setItem(key, JSON.stringify(payloadEntry))
						return payloadEntry.data
					}
				}

				return null

			} catch (e) {
				return null
			}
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
			const app = nuxtApp || useNuxtApp()
			app.payload.data[key] = entry
		}

		if (import.meta.client) {
			try {
				localStorage.setItem(key, JSON.stringify(entry))
			} catch (e) {
				// Quota exceeded or serialization error
			}
		}
	}
}
