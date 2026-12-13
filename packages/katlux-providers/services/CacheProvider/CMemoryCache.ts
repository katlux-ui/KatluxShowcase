import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { getSSRPayload } from '../hydration'
import { asCacheContext, extractCachePayloadData } from './cacheContextHelpers'


export class CMemoryCache extends ACacheProvider {
	private static instance: CMemoryCache | null = null
	private static _storage: Map<string, ICacheEntry<unknown>> | null = null

	private static get storage(): Map<string, ICacheEntry<unknown>> {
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
		const isClient = (typeof window !== 'undefined') || (typeof import.meta !== 'undefined' && !!import.meta.client)
		if (isClient && CMemoryCache.storage.size === 0) {
			this._hydrateFromPayload()
		}
		if (typeof window !== 'undefined') {
			this.runInitialCleanup('CMemoryCache')
		}
	}

	private async _hydrateFromPayload() {
		try {
			const payloadData = getSSRPayload()
			if (!payloadData) return

			for (const key in payloadData) {
				const value = payloadData[key]
				if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
					if (typeof (value as Partial<ICacheEntry<unknown>>).lifetime === 'number') {
						CMemoryCache.storage.set(key, value as ICacheEntry<unknown>)
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CMemoryCache payload hydration failed', e)
		}
	}

	async getKeyList(context?: unknown): Promise<Array<string>> {
		const prefix = 'cache:'
		if (this.isServer(context)) {
			const payload = getSSRPayload(context)
			if (!payload) return []
			return Object.keys(payload)
				.filter(k => k.startsWith(prefix))
				.map(k => k.substring(prefix.length))
		}
		return Array.from(CMemoryCache.storage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if (this.isServer(context)) {
			// On server, check only this request's isolated SSR payload
			try {
				const payloadData = getSSRPayload(context)
				if (payloadData && payloadData[prefixedKey]) {
					const entry = payloadData[prefixedKey] as ICacheEntry<T>
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						return entry.data
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] CMemoryCache error reading SSR payload for key: ' + key, e)
			}
			return null
		}

		const entry = CMemoryCache.storage.get(prefixedKey)
		if (entry) {
			if (Date.now() - entry.timestamp <= entry.lifetime) {
				return entry.data as T
			} else {
				CMemoryCache.storage.delete(prefixedKey)
			}
		}

		// Check SSR Payload (on client during hydration)
		try {
			const payloadData = getSSRPayload(context)

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					CMemoryCache.storage.set(prefixedKey, entry)
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] CMemoryCache error reading SSR payload for key: ' + key, e)
		}

		return null
	}

	private isServer(context?: unknown): boolean {
		const ctx = asCacheContext(context)
		return (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && !!import.meta.server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (this.isServer(context)) {
			if (context) {
				try {
					const payload = extractCachePayloadData(context)
					if (payload) {
						payload[prefixedKey] = entry
					}
				} catch (e) {
					console.warn('[Katlux Cache] CMemoryCache error writing SSR payload for key: ' + key, e)
				}
			}
			// Memory cache is for client-side memory only — never accumulate entries in server heap
			return
		}

		CMemoryCache.storage.set(prefixedKey, entry)
	}

	async remove(key: string, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key

		if (this.isServer(context)) {
			if (context) {
				try {
					const payload = extractCachePayloadData(context)
					if (payload && payload[prefixedKey]) {
						Reflect.deleteProperty(payload, prefixedKey)
					}
				} catch (e) {
					console.warn('[Katlux Cache] CMemoryCache error deleting key from SSR payload: ' + key, e)
				}
			}
			return
		}

		CMemoryCache.storage.delete(prefixedKey)
	}

	async removeByPrefix(prefix: string, context?: unknown): Promise<void> {
		const fullPrefix = 'cache:' + prefix

		if (this.isServer(context)) {
			if (context) {
				try {
					const payload = extractCachePayloadData(context)
					if (payload) {
						for (const key in payload) {
							if (key.startsWith(fullPrefix)) {
								Reflect.deleteProperty(payload, key)
							}
						}
					}
				} catch (e) {
					console.warn('[Katlux Cache] CMemoryCache error removing by prefix from SSR payload: ' + prefix, e)
				}
			}
			return
		}

		const keysToDelete: string[] = []
		for (const key of CMemoryCache.storage.keys()) {
			if (key.startsWith(fullPrefix)) {
				keysToDelete.push(key)
			}
		}
		for (const key of keysToDelete) {
			CMemoryCache.storage.delete(key)
		}
	}

	async getRemainingTime(key: string, context?: unknown): Promise<number | null> {
		const prefixedKey = 'cache:' + key
		if (this.isServer(context)) {
			const payload = getSSRPayload(context)
			if (payload && payload[prefixedKey]) {
				const entry = payload[prefixedKey] as ICacheEntry<unknown>
				return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
			}
			return null
		}
		const entry = CMemoryCache.storage.get(prefixedKey)
		if (!entry) return null
		return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
	}

	async cleanupExpired(): Promise<void> {
		// Only cleans client-side memory storage
		if (typeof window === 'undefined') return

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
