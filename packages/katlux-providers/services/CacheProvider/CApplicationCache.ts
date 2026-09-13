import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'

export class CApplicationCache extends ACacheProvider {
	private static instance: CApplicationCache | null = null
	private static _storage: Map<string, ICacheEntry<any>> | null = null

	private static get storage(): Map<string, ICacheEntry<any>> {
		if (!this._storage) {
			this._storage = new Map<string, ICacheEntry<any>>()
		}
		return this._storage
	}

	public static getInstance(): CApplicationCache {
		if (!this.instance) {
			this.instance = new CApplicationCache()
		}
		return this.instance
	}

	public static getSnapshot(): Map<string, ICacheEntry<any>> {
		return this.storage
	}

	private constructor() {
		super()
	}

	async getKeyList(context?: any): Promise<Array<string>> {
		const prefix = 'cache:'
		const storage = CApplicationCache.storage
		return Array.from(storage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: any): Promise<T | null> {
		if ((typeof window === 'undefined')) {
			const prefixedKey = 'cache:' + key
			const storage = CApplicationCache.storage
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

	async set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void> {
		if ((typeof window === 'undefined')) {
			const prefixedKey = 'cache:' + key
			const storage = CApplicationCache.storage
			storage.set(prefixedKey, {
				data,
				timestamp: Date.now(),
				lifetime
			})
		}
	}

	async remove(key: string, context?: any): Promise<void> {
		if ((typeof window === 'undefined')) {
			const prefixedKey = 'cache:' + key
			CApplicationCache.storage.delete(prefixedKey)
		}
	}

	async removeByPrefix(prefix: string, context?: any): Promise<void> {
		if ((typeof window === 'undefined')) {
			const fullPrefix = 'cache:' + prefix
			const storage = CApplicationCache.storage
			const keysToDelete: string[] = []

			for (const key of storage.keys()) {
				if (key.startsWith(fullPrefix)) {
					keysToDelete.push(key)
				}
			}

			for (const key of keysToDelete) {
				storage.delete(key)
			}
		}
	}

	async getRemainingTime(key: string, context?: any): Promise<number | null> {
		if ((typeof window === 'undefined')) {
			const prefixedKey = 'cache:' + key
			const storage = CApplicationCache.storage
			const entry = storage.get(prefixedKey)
			if (!entry) return null
			return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if ((typeof window === 'undefined')) {
			const prefix = 'cache:'
			const now = Date.now()
			const storage = CApplicationCache.storage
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
