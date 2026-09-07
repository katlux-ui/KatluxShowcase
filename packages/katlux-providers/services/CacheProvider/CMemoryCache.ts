import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getNuxtApp } from '@katlux/providers/nuxtAppCompat'


export class CMemoryCache extends ACacheProvider {
	private static instance: CMemoryCache | null = null
	private static _storage: Map<string, ICacheEntry<any>> | null = null

	private static get storage(): Map<string, ICacheEntry<any>> {
		if (!this._storage) this._storage = new Map()
		return this._storage
	}

	public static getInstance(): CMemoryCache {
		if (!this.instance) {
			this.instance = new CMemoryCache()
		}
		return this.instance
	}

	private constructor() {
		super()
		if (import.meta.client && CMemoryCache.storage.size === 0) {
			this._hydrateFromPayload()
		}
	}

	private async _hydrateFromPayload() {
		try {
			const nuxtApp = await getNuxtApp()
			const payloadData = nuxtApp?.payload?.data || (globalThis as any).__NUXT__?.payload?.data
			if (!payloadData) return

			for (const key in payloadData) {
				const value = payloadData[key]
				if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
					if (typeof (value as any).lifetime === 'number') {
						CMemoryCache.storage.set(key, value as ICacheEntry<any>)
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CMemoryCache payload hydration failed', e)
		}
	}

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		return Array.from(CMemoryCache.storage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if (import.meta.client || typeof window === 'undefined') {
			const entry = CMemoryCache.storage.get(prefixedKey)
			if (entry) {
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					return entry.data as T
				} else {
					CMemoryCache.storage.delete(prefixedKey)
				}
			}
		}

		// Check SSR Payload
		try {
			let payloadData: any = null
			if (import.meta.client) {
				payloadData = (globalThis as any).__NUXT__?.payload?.data
			} else if (nuxtApp) {
				payloadData = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
			}

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					if (import.meta.client || typeof window === 'undefined') {
						CMemoryCache.storage.set(prefixedKey, entry)
					}
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CMemoryCache error reading SSR payload for key: ' + key, e)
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
				console.warn('[Katlux Cache] CMemoryCache error writing SSR payload for key: ' + key, e)
			}
		}

		if (import.meta.client || typeof window === 'undefined') {
			CMemoryCache.storage.set(prefixedKey, entry)
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		CMemoryCache.storage.delete(prefixedKey)

		if (import.meta.server && nuxtApp) {
			try {
				const payload = (nuxtApp as any).payload?.data || (nuxtApp as any).ssrContext?.payload?.data
				if (payload && payload[prefixedKey]) {
					delete payload[prefixedKey]
				}
			} catch (e) {
				console.warn('[Katlux Cache] CMemoryCache error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, nuxtApp?: any): Promise<void> {
		const fullPrefix = 'cache:' + prefix

		const keysToDelete: string[] = []
		for (const key of CMemoryCache.storage.keys()) {
			if (key.startsWith(fullPrefix)) {
				keysToDelete.push(key)
			}
		}
		for (const key of keysToDelete) {
			CMemoryCache.storage.delete(key)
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
				console.warn('[Katlux Cache] CMemoryCache error removing prefix from SSR payload: ' + prefix, e)
			}
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		const prefixedKey = 'cache:' + key
		const entry = CMemoryCache.storage.get(prefixedKey)
		if (!entry) return null
		return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
	}

	async cleanupExpired(): Promise<void> {
		const prefix = 'cache:'
		const now = Date.now()
		const keysToDelete: string[] = []

		for (const [key, entry] of CMemoryCache.storage.entries()) {
			if (key.startsWith(prefix)) {
				if (now - entry.timestamp > entry.lifetime) {
					keysToDelete.push(key)
				}
			}
		}

		for (const key of keysToDelete) {
			CMemoryCache.storage.delete(key)
		}
	}
}
