import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../RequestProvider/types'

// Global cache storage for Application strategy (Server Side Only)
const applicationCache = new Map<string, ICacheEntry<any>>()

export class CApplicationCache extends ACacheProvider {
	get<T>(key: string, nuxtApp?: any): T | null {
		if (import.meta.server) {
			const entry = applicationCache.get(key)
			if (!entry) return null

			if (Date.now() - entry.timestamp > entry.lifetime) {
				applicationCache.delete(key)
				return null
			}

			return entry.data as T
		}
		return null
	}

	set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): void {
		if (import.meta.server) {
			applicationCache.set(key, {
				data,
				timestamp: Date.now(),
				lifetime
			})
		}
	}
}
