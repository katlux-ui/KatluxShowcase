import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'

const getGlobalStorage = () => {
	const globalAny = globalThis as any
	if (!globalAny._applicationCacheStorage) {
		globalAny._applicationCacheStorage = new Map<string, ICacheEntry<any>>()
	}
	return globalAny._applicationCacheStorage as Map<string, ICacheEntry<any>>
}

export class CApplicationCache extends ACacheProvider {
	public static get debugStorage() { return getGlobalStorage() } // Expose for debugging

	private get storage() {
		return getGlobalStorage()
	}

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		const storage = this.storage
		return Array.from(storage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		if (import.meta.server) {
			const prefixedKey = 'cache:' + key
			const storage = this.storage
			const entry = storage.get(prefixedKey)
			if (!entry) return null

			if (Date.now() - entry.timestamp > entry.lifetime) {
				storage.delete(prefixedKey)
				return null
			}

			return entry.data as T
		}
		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		if (import.meta.server) {
			const prefixedKey = 'cache:' + key
			const storage = this.storage
			storage.set(prefixedKey, {
				data,
				timestamp: Date.now(),
				lifetime
			})
		}
	}

	async remove(key: string, nuxtApp?: any): Promise<void> {
		if (import.meta.server) {
			const prefixedKey = 'cache:' + key
			this.storage.delete(prefixedKey)
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		if (import.meta.server) {
			const prefixedKey = 'cache:' + key
			const storage = this.storage
			const entry = storage.get(prefixedKey)
			if (!entry) return null
			return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.server) {
			const prefix = 'cache:'
			const now = Date.now()
			const storage = this.storage
			const keysToDelete: string[] = []

			for (const [key, entry] of storage.entries()) {
				if (key.startsWith(prefix)) {
					if (now - entry.timestamp > entry.lifetime) {
						keysToDelete.push(key)
					}
				}
			}

			for (const key of keysToDelete) {
				storage.delete(key)
			}
		}
	}
}
