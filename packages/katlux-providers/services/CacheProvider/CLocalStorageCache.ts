import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getNuxtApp } from '@katlux/providers/nuxtAppCompat'


export class CLocalStorageCache extends ACacheProvider {
	private static instance: CLocalStorageCache | null = null

	public static getInstance(): CLocalStorageCache {
		if (!this.instance) {
			this.instance = new CLocalStorageCache()
		}
		return this.instance
	}

	public type = 'LocalStorage'

	private constructor() {
		super()
		if (import.meta.client) {
			this._hydrateFromPayload()
		}
	}

	private async _hydrateFromPayload() {
		try {
			const nuxtApp = await getNuxtApp()
			const payloadData = nuxtApp?.payload?.data || (window as any).__NUXT__?.payload?.data
			if (!payloadData) return

			const prefix = 'cache:'
			for (const key in payloadData) {
				if (key.startsWith(prefix)) {
					const value = payloadData[key]
					if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
						try {
							localStorage.setItem(key, JSON.stringify(value))
						} catch (e) {
							console.warn('[Katlux Cache] LocalStorage quota error during hydration for key: ' + key, e)
						}
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] LocalStorage payload hydration failed', e)
		}
	}

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		if (!import.meta.client) return []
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
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error parsing cached entry for key: ' + key, e)
			}
		}

		// 2. Check SSR Payload (Hydration/Request Scoped Reuse)
		// On server, payload is in nuxtApp. On client, it's also in nuxtApp if passed, or window.__NUXT__
		try {
			let payloadData: any = null
			if (import.meta.client) {
				payloadData = (window as any).__NUXT__?.payload?.data
			} else if (nuxtApp) {
				payloadData = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
			}

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					if (import.meta.client) {
						localStorage.setItem(prefixedKey, JSON.stringify(entry))
					}
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] LocalStorage error reading SSR payload for key: ' + key, e)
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

		if (import.meta.server && nuxtApp) {
			// Write to Payload for hydration
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload) {
					payload[prefixedKey] = entry
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error writing to SSR payload for key: ' + key, e)
			}
		}

		if (import.meta.client) {
			try {
				localStorage.setItem(prefixedKey, JSON.stringify(entry))
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage setItem error (possible quota exceeded) for key: ' + key, e)
			}
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		if (import.meta.client) {
			localStorage.removeItem(prefixedKey)
		}
		if (import.meta.server && nuxtApp) {
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload && payload[prefixedKey]) {
					delete payload[prefixedKey]
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, nuxtApp?: any): Promise<void> {
		const fullPrefix = 'cache:' + prefix
		if (import.meta.client) {
			const keysToDelete: string[] = []
			for (let i = 0; i < localStorage.length; i++) {
				const key = localStorage.key(i)
				if (key && key.startsWith(fullPrefix)) {
					keysToDelete.push(key)
				}
			}
			for (const key of keysToDelete) {
				localStorage.removeItem(key)
			}
		}
		if (import.meta.server && nuxtApp) {
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload) {
					for (const key in payload) {
						if (key.startsWith(fullPrefix)) {
							delete payload[key]
						}
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error removing prefix from SSR payload: ' + prefix, e)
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
				console.warn('[Katlux Cache] LocalStorage error parsing entry in getRemainingTime for key: ' + key, e)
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
								keysToDelete.push(key)
							}
						}
					}
				}

				for (const key of keysToDelete) {
					localStorage.removeItem(key)
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error during cleanupExpired', e)
			}
		}
	}
}
