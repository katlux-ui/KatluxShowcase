import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../RequestProvider/types'

// Global cache storage for Application strategy (Server Side Only)
const applicationCache = new Map<string, ICacheEntry<any>>()

export class CApplicationCache extends ACacheProvider {
	constructor(cacheKey: string) {
		super(cacheKey)
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		if (import.meta.server) {
			const prefixedKey = this.getPrefixedKey(key)
			const entry = applicationCache.get(prefixedKey)
			if (!entry) return null

			if (Date.now() - entry.timestamp > entry.lifetime) {
				applicationCache.delete(prefixedKey)
				return null
			}

			return entry.data as T
		}
		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		if (import.meta.server) {
			applicationCache.set(this.getPrefixedKey(key), {
				data,
				timestamp: Date.now(),
				lifetime
			})
		}
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.server) {
			const prefix = `${this.cacheKey}:`
			const now = Date.now()
			const keysToDelete: string[] = []

			for (const [key, entry] of applicationCache.entries()) {
				if (key.startsWith(prefix)) {
					if (now - entry.timestamp > entry.lifetime) {
						keysToDelete.push(key)
					}
				}
			}

			for (const key of keysToDelete) {
				applicationCache.delete(key)
			}
		}
	}
}
