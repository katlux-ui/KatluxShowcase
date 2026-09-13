import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getSSRPayload } from '../hydration'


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
		if ((typeof window !== 'undefined')) {
			this._hydrateFromPayload()
		}
	}

	private async _hydrateFromPayload() {
		try {
			const payloadData = getSSRPayload()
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

	async getKeyList(context?: any): Promise<Array<string>> {
		if (!(typeof window !== 'undefined')) return []
		const prefix = 'cache:'
		return Object.keys(localStorage)
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if ((typeof window !== 'undefined')) {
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
		try {
			const payloadData = getSSRPayload(context)

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					if ((typeof window !== 'undefined')) {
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

	async set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		// LocalStorage is client-only. We do not write to the SSR payload here because
		// cache entries (even with hashed keys) must not be embedded into HTML.
		// Hydration on client will re-fetch as needed.

		if ((typeof window !== 'undefined')) {
			try {
				localStorage.setItem(prefixedKey, JSON.stringify(entry))
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage setItem error (possible quota exceeded) for key: ' + key, e)
			}
		}
	}

	async remove(key: string, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		if ((typeof window !== 'undefined')) {
			localStorage.removeItem(prefixedKey)
		}
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = context.payload?.data || context.ssrContext?.payload?.data
				if (payload && payload[prefixedKey]) {
					delete payload[prefixedKey]
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, context?: any): Promise<void> {
		const fullPrefix = 'cache:' + prefix
		if ((typeof window !== 'undefined')) {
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
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = context.payload?.data || context.ssrContext?.payload?.data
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

	async getRemainingTime(key: string, context?: any): Promise<number | null> {
		if ((typeof window !== 'undefined')) {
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
		if ((typeof window !== 'undefined')) {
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
