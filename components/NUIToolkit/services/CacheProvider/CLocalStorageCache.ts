import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { useNuxtApp } from '#app' // Added this import for useNuxtApp

export class CLocalStorageCache extends ACacheProvider {
	public type = 'LocalStorage'

	constructor() {
		super()
		if (import.meta.client) {
			try {
				const nuxtApp = useNuxtApp()
				const payloadData = nuxtApp.payload.data
				const prefix = 'cache:'

				for (const key in payloadData) {
					if (key.startsWith(prefix)) {
						const value = payloadData[key]
						if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
							// Eagerly persist to LocalStorage
							try {
								localStorage.setItem(key, JSON.stringify(value))
							} catch (e) {
								// Ignore quota errors
							}
						}
					}
				}
			} catch (e) {
				// Silent fail
			}
		}
	}
	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		return Object.keys(localStorage)
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}
	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if (import.meta.client) {
			try {
				// 1. Check LocalStorage
				const stored = localStorage.getItem(prefixedKey)
				if (stored) {
					const entry: ICacheEntry<T> = JSON.parse(stored)
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						return entry.data
					} else {
						localStorage.removeItem(prefixedKey)
					}
				}

				// 2. Check SSR Payload (Hydration)
				const app = nuxtApp || useNuxtApp()
				const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

				if (payloadEntry) {
					// Validate lifetime even for payload (though usually fresh)
					if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
						// Save to LocalStorage for future use
						localStorage.setItem(prefixedKey, JSON.stringify(payloadEntry))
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
			const app = nuxtApp || useNuxtApp()
			app.payload.data[prefixedKey] = entry
		}

		if (import.meta.client) {
			try {
				localStorage.setItem(prefixedKey, JSON.stringify(entry))
			} catch (e) {
				// Quota exceeded or serialization error
			}
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		if (import.meta.client) {
			const prefixedKey = 'cache:' + key
			const entryStr = localStorage.getItem(prefixedKey)
			if (!entryStr) return null

			try {
				const entry: ICacheEntry<any> = JSON.parse(entryStr)
				return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
			} catch (e) {
				return null
			}
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.client) {
			try {
				const prefix = 'cache:'
				const now = Date.now()
				const keysToDelete: string[] = []

				// Scan localStorage for entries with our prefix
				for (let i = 0; i < localStorage.length; i++) {
					const key = localStorage.key(i)
					if (key && key.startsWith(prefix)) {
						const stored = localStorage.getItem(key)
						if (stored) {
							try {
								const entry: ICacheEntry<any> = JSON.parse(stored)
								if (now - entry.timestamp > entry.lifetime) {
									keysToDelete.push(key)
								}
							} catch (e) {
								// Invalid entry, remove it
								keysToDelete.push(key)
							}
						}
					}
				}

				for (const key of keysToDelete) {
					localStorage.removeItem(key)
				}
			} catch (e) {
				// Silent fail
			}
		}
	}

}
