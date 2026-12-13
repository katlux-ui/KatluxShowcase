import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { asCacheContext, extractCacheEvent } from './cacheContextHelpers'

export class CApplicationCache extends ACacheProvider {
	private static instance: CApplicationCache | null = null
	private static _storage: Map<string, ICacheEntry<unknown>> | null = null

	private static get storage(): Map<string, ICacheEntry<unknown>> {
		if (!this._storage) {
			this._storage = new Map<string, ICacheEntry<unknown>>()
		}
		return this._storage
	}

	public static getInstance(): CApplicationCache {
		if (!this.instance) {
			this.instance = new CApplicationCache()
		}
		return this.instance
	}

	static readonly MAX_ENTRIES = 10000

	public static getSnapshot(): Map<string, ICacheEntry<unknown>> {
		return this.storage
	}

	/**
	 * Purges expired entries when storage size reaches MAX_ENTRIES watermark.
	 * Avoids persistent background setInterval timers on Node.js/SSR.
	 */
	static purgeExpiredEntries(): void {
		const now = Date.now()
		const storage = this.storage
		for (const [key, entry] of storage.entries()) {
			if (now - entry.timestamp > entry.lifetime) {
				storage.delete(key)
			}
		}
	}

	/**
	 * Clears all cached entries (used for test isolation).
	 */
	static clear(): void {
		this._storage?.clear()
	}

	private constructor() {
		super()
		if (this.isServer()) {
			this.runInitialCleanup('CApplicationCache')
		}
	}

	private isServer(context?: unknown): boolean {
		const ctx = asCacheContext(context)
		const event = extractCacheEvent(context)
		return (typeof window === 'undefined') || !!event || !!ctx?.ssrContext || (typeof import.meta !== 'undefined' && !!import.meta.server)
	}

	async getKeyList(context?: unknown): Promise<Array<string>> {
		if (!this.isServer(context)) return []
		const prefix = 'cache:'
		const storage = CApplicationCache.storage
		return Array.from(storage.keys())
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		if (this.isServer(context)) {
			const prefixedKey = 'cache:' + key
			const storage = CApplicationCache.storage
			const entry = storage.get(prefixedKey)
			if (!entry) return null

			if (Date.now() - entry.timestamp > entry.lifetime) {
				storage.delete(prefixedKey)
				return null
			}

			// Refresh LRU order on access
			storage.delete(prefixedKey)
			storage.set(prefixedKey, entry)

			return entry.data as T
		}
		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		if (this.isServer(context)) {
			const storage = CApplicationCache.storage
			if (storage.size >= CApplicationCache.MAX_ENTRIES) {
				CApplicationCache.purgeExpiredEntries()
				while (storage.size >= CApplicationCache.MAX_ENTRIES) {
					const oldestKey = storage.keys().next().value
					if (oldestKey) {
						storage.delete(oldestKey)
					} else {
						break
					}
				}
			}
			const prefixedKey = 'cache:' + key
			if (storage.has(prefixedKey)) {
				storage.delete(prefixedKey)
			}
			storage.set(prefixedKey, {
				data,
				timestamp: Date.now(),
				lifetime
			})
		}
	}

	async remove(key: string, context?: unknown): Promise<void> {
		if (this.isServer(context)) {
			const prefixedKey = 'cache:' + key
			CApplicationCache.storage.delete(prefixedKey)
		}
	}

	async removeByPrefix(prefix: string, context?: unknown): Promise<void> {
		if (this.isServer(context)) {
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

	async getRemainingTime(key: string, context?: unknown): Promise<number | null> {
		if (this.isServer(context)) {
			const prefixedKey = 'cache:' + key
			const storage = CApplicationCache.storage
			const entry = storage.get(prefixedKey)
			if (!entry) return null
			return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
		}
		return null
	}

	async cleanupExpired(context?: unknown): Promise<void> {
		if (this.isServer(context)) {
			CApplicationCache.purgeExpiredEntries()
		}
	}
}
