import type { ICacheEntry } from '../types'

// Global cache storage for Application strategy (Server Side Only)
const applicationCache = new Map<string, ICacheEntry<any>>()

export const getServerCache = <T>(key: string): T | null => {
	const entry = applicationCache.get(key)
	if (!entry) return null

	if (Date.now() - entry.timestamp > entry.lifetime) {
		applicationCache.delete(key)
		return null
	}

	return entry.data as T
}

export const setServerCache = <T>(key: string, data: T, lifetime: number) => {
	applicationCache.set(key, {
		data,
		timestamp: Date.now(),
		lifetime
	})
}
