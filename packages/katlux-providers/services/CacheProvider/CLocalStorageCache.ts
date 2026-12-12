import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry, ICacheQuotaOptions } from '../types'
import { getSSRPayload } from '../hydration'
import { CMemoryCache } from './CMemoryCache'
import { extractCachePayloadData } from './cacheContextHelpers'

export class CLocalStorageCache extends ACacheProvider {
	private static instance: CLocalStorageCache | null = null
	private static _writeCount = 0

	public static getInstance(): CLocalStorageCache {
		if (!this.instance) {
			this.instance = new CLocalStorageCache()
		}
		return this.instance
	}

	public type = 'LocalStorage'

	private quotaOptions: Required<ICacheQuotaOptions> = {
		maxEntries: 1000,
		maxSizeBytes: 4 * 1024 * 1024, // 4MB default safety margin for LocalStorage
		quotaThresholdRatio: 0.8,      // Evict when approaching 80%
		fallbackToMemory: true,
		accessThrottleMs: 60_000       // Default: throttle lastAccessed disk write to once per 60s
	}

	private inMemoryAccessMeta: Map<string, { lastAccessed: number; accessCount: number }> = new Map()

	public configureQuota(options: Partial<ICacheQuotaOptions>): void {
		this.quotaOptions = { ...this.quotaOptions, ...options }
	}

	public getQuotaOptions(): Required<ICacheQuotaOptions> {
		return { ...this.quotaOptions }
	}

	private constructor() {
		super()
		if ((typeof window !== 'undefined')) {
			this._hydrateFromPayload()
			this.runInitialCleanup('CLocalStorageCache')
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

	/**
	 * Estimates current cache storage consumption in bytes and item counts without full JSON.parse overhead.
	 */
	public estimateStorageUsage(): { totalBytes: number; entryCount: number; thresholdBytes: number; isNearQuota: boolean } {
		const thresholdBytes = this.quotaOptions.maxSizeBytes * this.quotaOptions.quotaThresholdRatio
		if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
			return { totalBytes: 0, entryCount: 0, thresholdBytes, isNearQuota: false }
		}
		const prefix = 'cache:'
		let totalBytes = 0
		let entryCount = 0

		for (let i = 0; i < localStorage.length; i++) {
			const fullKey = localStorage.key(i)
			if (fullKey && fullKey.startsWith(prefix)) {
				entryCount++
				const raw = localStorage.getItem(fullKey)
				if (raw) {
					totalBytes += (fullKey.length + raw.length) * 2
				}
			}
		}

		const isNearQuota = totalBytes >= thresholdBytes || entryCount >= (this.quotaOptions.maxEntries * this.quotaOptions.quotaThresholdRatio)
		return {
			totalBytes,
			entryCount,
			thresholdBytes,
			isNearQuota
		}
	}

	/**
	 * Inspects all cache:* items in LocalStorage and returns metadata sorted for LRU analysis.
	 */
	private _getCacheEntriesMetadata(): Array<{ fullKey: string; key: string; entry: ICacheEntry<unknown>; sizeBytes: number }> {
		if (typeof window === 'undefined' || typeof localStorage === 'undefined') return []
		const prefix = 'cache:'
		const items: Array<{ fullKey: string; key: string; entry: ICacheEntry<unknown>; sizeBytes: number }> = []

		for (let i = 0; i < localStorage.length; i++) {
			const fullKey = localStorage.key(i)
			if (fullKey && fullKey.startsWith(prefix)) {
				const raw = localStorage.getItem(fullKey)
				if (raw) {
					try {
						const entry: ICacheEntry<unknown> = JSON.parse(raw)
						const memMeta = this.inMemoryAccessMeta.get(fullKey)
						if (memMeta) {
							if (memMeta.lastAccessed > (entry.lastAccessed || 0)) {
								entry.lastAccessed = memMeta.lastAccessed
							}
							if (memMeta.accessCount > (entry.accessCount || 0)) {
								entry.accessCount = memMeta.accessCount
							}
						}
						// UTF-16 characters are 2 bytes in memory/storage
						const sizeBytes = (fullKey.length + raw.length) * 2
						items.push({
							fullKey,
							key: fullKey.substring(prefix.length),
							entry,
							sizeBytes
						})
					} catch {
						// Corrupt entry - treat as zero size for deletion
						items.push({
							fullKey,
							key: fullKey.substring(prefix.length),
							entry: { data: null, timestamp: 0, lifetime: 0 },
							sizeBytes: fullKey.length * 2
						})
					}
				}
			}
		}
		return items
	}

	/**
	 * Evicts least recently used or oldest entries until storage usage drops by targetRatio.
	 * Returns number of evicted items.
	 */
	public evictLRU(targetRatio: number = 0.25): number {
		if (typeof window === 'undefined' || typeof localStorage === 'undefined') return 0
		const items = this._getCacheEntriesMetadata()
		if (items.length === 0) return 0

		// Sort ascending: smallest lastAccessed/timestamp first (least recently used)
		items.sort((a, b) => {
			const timeA = a.entry.lastAccessed || a.entry.timestamp || 0
			const timeB = b.entry.lastAccessed || b.entry.timestamp || 0
			return timeA - timeB
		})

		const totalBytes = items.reduce((acc, it) => acc + it.sizeBytes, 0)
		const targetBytesToEvict = totalBytes * targetRatio
		const minItemsToEvict = Math.max(1, Math.round(items.length * targetRatio))

		let evictedBytes = 0
		let evictedCount = 0

		for (const item of items) {
			try {
				localStorage.removeItem(item.fullKey)
				evictedBytes += item.sizeBytes
				evictedCount++
				if (evictedCount >= minItemsToEvict || evictedBytes >= targetBytesToEvict) {
					break
				}
			} catch (e) {
				console.warn('[Katlux Cache] Error during LRU eviction for key: ' + item.fullKey, e)
			}
		}

		return evictedCount
	}

	async getKeyList(_context?: unknown): Promise<Array<string>> {
		if (!(typeof window !== 'undefined')) return []
		const prefix = 'cache:'
		return Object.keys(localStorage)
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if ((typeof window !== 'undefined')) {
			try {
				// 1. Check LocalStorage
				const stored = localStorage.getItem(prefixedKey)
				if (stored) {
					const entry: ICacheEntry<T> = JSON.parse(stored)
					const now = Date.now()
					if (now - entry.timestamp <= entry.lifetime) {
						// 1. In-memory access metadata tracking (zero disk I/O overhead)
						const memMeta = this.inMemoryAccessMeta.get(prefixedKey)
						const currentCount = (memMeta?.accessCount ?? entry.accessCount ?? 0) + 1
						this.inMemoryAccessMeta.set(prefixedKey, { lastAccessed: now, accessCount: currentCount })

						// 2. Throttled write-back to localStorage: only sync if throttle disabled (<= 0) or interval elapsed
						const lastWritten = entry.lastAccessed || entry.timestamp || 0
						if (this.quotaOptions.accessThrottleMs <= 0 || (now - lastWritten >= this.quotaOptions.accessThrottleMs)) {
							entry.lastAccessed = now
							entry.accessCount = currentCount
							try {
								localStorage.setItem(prefixedKey, JSON.stringify(entry))
							} catch {
								// Non-critical if updating access timestamp fails
							}
						}
						return entry.data
					} else {
						this.inMemoryAccessMeta.delete(prefixedKey)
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

			if (payloadData) {
				const matchedKey = payloadData[prefixedKey]
					? prefixedKey
					: Object.keys(payloadData).find(k => k === prefixedKey || k.startsWith(prefixedKey + '|'))
				if (matchedKey && payloadData[matchedKey]) {
					const entry = payloadData[matchedKey] as ICacheEntry<T>
					if (Date.now() - entry.timestamp <= entry.lifetime) {
						if ((typeof window !== 'undefined')) {
							try {
								localStorage.setItem(prefixedKey, JSON.stringify(entry))
							} catch {
								// Ignored during hydration
							}
						}
						return entry.data
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] LocalStorage error reading SSR payload for key: ' + key, e)
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		const now = Date.now()
		this.inMemoryAccessMeta.set(prefixedKey, { lastAccessed: now, accessCount: 1 })
		const entry: ICacheEntry<T> = {
			data,
			timestamp: now,
			lifetime,
			lastAccessed: now,
			accessCount: 1
		}

		// LocalStorage is client-only.
		if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
			// Proactive quota guard:
			// 1) O(1) entry count check using localStorage.length against maxEntries * quotaThresholdRatio
			// 2) Periodic byte size scan every 50 writes (or when entry count triggers) to avoid heavy getItem scan on every write
			const nearEntriesLimit = Boolean(
				this.quotaOptions.maxEntries &&
				localStorage.length >= (this.quotaOptions.maxEntries * this.quotaOptions.quotaThresholdRatio)
			)

			if (nearEntriesLimit || ++CLocalStorageCache._writeCount % 50 === 0) {
				try {
					const usage = this.estimateStorageUsage()
					if (usage.isNearQuota) {
						this.evictLRU(0.25)
					}
				} catch {
					// Quota estimation non-fatal
				}
			}

			const serialized = JSON.stringify(entry)
			try {
				localStorage.setItem(prefixedKey, serialized)
			} catch {
				console.warn('[Katlux Cache] LocalStorage setItem error (quota exceeded) for key: ' + key + ', triggering reactive LRU eviction')
				// Reactive LRU eviction on QuotaExceededError
				try {
					this.evictLRU(0.35)
					localStorage.setItem(prefixedKey, serialized)
					return
				} catch (retryError) {
					console.warn('[Katlux Cache] LocalStorage write retry failed after LRU eviction')
					if (this.quotaOptions.fallbackToMemory) {
						console.warn('[Katlux Cache] Falling back to CMemoryCache for key: ' + key)
						await CMemoryCache.getInstance().set(key, data, lifetime, context)
						return
					}
					throw retryError
				}
			}
		} else if (this.quotaOptions.fallbackToMemory) {
			// If window/localStorage is missing in client context, store in memory
			await CMemoryCache.getInstance().set(key, data, lifetime, context)
		}
	}

	async remove(key: string, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		this.inMemoryAccessMeta.delete(prefixedKey)
		if ((typeof window !== 'undefined')) {
			localStorage.removeItem(prefixedKey)
		}
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = extractCachePayloadData(context)
				if (payload && payload[prefixedKey]) {
					Reflect.deleteProperty(payload, prefixedKey)
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, context?: unknown): Promise<void> {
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
				this.inMemoryAccessMeta.delete(key)
				localStorage.removeItem(key)
			}
		}
		if ((typeof window === 'undefined') && context) {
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
				console.warn('[Katlux Cache] LocalStorage error removing prefix from SSR payload: ' + prefix, e)
			}
		}
	}

	async getRemainingTime(key: string, _context?: unknown): Promise<number | null> {
		if ((typeof window !== 'undefined')) {
			const prefixedKey = 'cache:' + key
			const entryStr = localStorage.getItem(prefixedKey)
			if (!entryStr) return null

			try {
				const entry: ICacheEntry<unknown> = JSON.parse(entryStr)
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
								const entry: ICacheEntry<unknown> = JSON.parse(stored)
								if (now - entry.timestamp > entry.lifetime) {
									keysToDelete.push(key)
								}
							} catch {
								keysToDelete.push(key)
							}
						}
					}
				}

				for (const key of keysToDelete) {
					this.inMemoryAccessMeta.delete(key)
					localStorage.removeItem(key)
				}
			} catch (e) {
				console.warn('[Katlux Cache] LocalStorage error during cleanupExpired', e)
			}
		}
	}
}
