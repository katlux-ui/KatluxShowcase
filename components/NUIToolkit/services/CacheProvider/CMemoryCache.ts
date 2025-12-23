import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'

const memoryStorage = new Map<string, ICacheEntry<any>>()

export class CMemoryCache extends ACacheProvider {
	public storage = memoryStorage

	constructor() {
		super()
		if (import.meta.client && memoryStorage.size === 0) {
			this._hydrateFromPayload()
		}
	}

	private _hydrateFromPayload() {
		try {
			const payloadData = (window as any).__NUXT__?.payload?.data
			if (!payloadData) return

			for (const key in payloadData) {
				const value = payloadData[key]
				if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
					if (typeof (value as any).lifetime === 'number') {
						memoryStorage.set(key, value as ICacheEntry<any>)
					}
				}
			}
		} catch (e) {
			// Silent fail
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

		if (import.meta.client) {
			const entry = memoryStorage.get(prefixedKey)
			if (entry) {
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					return entry.data as T
				} else {
					memoryStorage.delete(prefixedKey)
				}
			}
		}

		// Check SSR Payload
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
						memoryStorage.set(prefixedKey, entry)
					}
					return entry.data
				}
			}
		} catch (e) {
			// Silent fail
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
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload) {
					payload[prefixedKey] = entry
				}
			} catch (e) {
				// Silent fail
			}
		}

		if (import.meta.client) {
			memoryStorage.set(prefixedKey, entry)
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		memoryStorage.delete(prefixedKey)

		if (import.meta.server && nuxtApp) {
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload && payload[prefixedKey]) {
					delete payload[prefixedKey]
				}
			} catch (e) {
				// Silent fail
			}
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
