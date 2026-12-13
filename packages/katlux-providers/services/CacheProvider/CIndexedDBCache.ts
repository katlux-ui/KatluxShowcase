import { ACacheProvider } from './ACacheProvider'
import { KatluxIndexedDB, type TKatluxStore } from './KatluxIndexedDB'
import type { ICacheEntry, ICacheQuotaOptions } from '../types'
import { getSSRPayload } from '../hydration'
import { CMemoryCache } from './CMemoryCache'
import { extractCachePayloadData } from './cacheContextHelpers'

export class CIndexedDBCache extends ACacheProvider {
	private static instance: CIndexedDBCache | null = null
	private static instances = new Map<string, CIndexedDBCache>()
	public readonly storeName: string

	private quotaOptions: Required<ICacheQuotaOptions> = {
		maxEntries: 5000,
		maxSizeBytes: 50 * 1024 * 1024, // 50MB default for IndexedDB
		quotaThresholdRatio: 0.8,       // 80% threshold
		fallbackToMemory: true,
		accessThrottleMs: 60_000        // Default: throttle lastAccessed writeStore.put to once per 60s
	}

	public configureQuota(options: Partial<ICacheQuotaOptions>): void {
		this.quotaOptions = { ...this.quotaOptions, ...options }
	}

	public getQuotaOptions(): Required<ICacheQuotaOptions> {
		return { ...this.quotaOptions }
	}

	public static getInstance(storeName: string = 'cache'): CIndexedDBCache {
		if (storeName === 'cache' && this.instance) {
			return this.instance
		}
		if (!this.instances.has(storeName)) {
			const inst = new CIndexedDBCache(storeName)
			this.instances.set(storeName, inst)
			if (storeName === 'cache') {
				this.instance = inst
			}
		}
		return this.instances.get(storeName)!
	}

	public constructor(storeName: string = 'cache') {
		super()
		this.storeName = storeName
		if ((typeof window !== 'undefined')) {
			this._hydrateFromPayload()
			this.runInitialCleanup('CIndexedDBCache')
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
						KatluxIndexedDB.open().then(async (db) => {
							try {
								const tx = db.transaction(this.storeName, 'readwrite')
								const store = tx.objectStore(this.storeName)
								store.put(value, key)
								tx.commit?.()
							} catch (e) {
								console.warn('[Katlux Cache] IndexedDB error storing hydrated entry for key: ' + key, e)
							}
						}).catch((err) => {
							console.warn('[Katlux Cache] IndexedDB open error during hydration', err)
						})
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB payload hydration failed', e)
		}
	}

	private async getStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
		return KatluxIndexedDB.getStore(this.storeName as TKatluxStore, mode)
	}

	/**
	 * Checks browser navigator.storage estimate to see if storage usage is near quota.
	 */
	public async estimateStorageUsage(): Promise<{ quota: number; usage: number; ratio: number; isNearQuota: boolean }> {
		let isNearQuota = false
		let usage = 0
		let quota = 0
		let ratio = 0

		if (typeof window !== 'undefined') {
			try {
				const store = await this.getStore('readonly')
				const count = await new Promise<number>((resolve) => {
					const req = store.count()
					req.onsuccess = () => resolve(req.result || 0)
					req.onerror = () => resolve(0)
				})
				if (count >= this.quotaOptions.maxEntries * this.quotaOptions.quotaThresholdRatio) {
					isNearQuota = true
				}
			} catch {
				// Store count non-fatal
			}

			if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
				try {
					const estimate = await navigator.storage.estimate()
					quota = estimate.quota || 0
					usage = estimate.usage || 0
					ratio = quota > 0 ? usage / quota : 0
					if (ratio >= this.quotaOptions.quotaThresholdRatio || (this.quotaOptions.maxSizeBytes > 0 && usage >= this.quotaOptions.maxSizeBytes * this.quotaOptions.quotaThresholdRatio)) {
						isNearQuota = true
					}
				} catch {
					// Estimate non-fatal
				}
			}
		}
		return { quota, usage, ratio, isNearQuota }
	}

	/**
	 * Evicts least recently used entries from IndexedDB.
	 */
	public async evictLRU(targetRatio: number = 0.25): Promise<number> {
		if (typeof window === 'undefined') return 0
		try {
			const readStore = await this.getStore('readonly')
			const keys = await new Promise<string[]>((resolve, reject) => {
				const req = readStore.getAllKeys()
				req.onsuccess = () => resolve(req.result as string[])
				req.onerror = () => reject(req.error)
			})

			const prefix = 'cache:'
			const cacheKeys = keys.filter(k => k.startsWith(prefix))
			if (cacheKeys.length === 0) return 0

			const entriesWithKeys: Array<{ key: string; entry: ICacheEntry<unknown> }> = []
			for (const k of cacheKeys) {
				const entry = await new Promise<ICacheEntry<unknown> | undefined>((resolve) => {
					const req = readStore.get(k)
					req.onsuccess = () => resolve(req.result)
					req.onerror = () => resolve(undefined)
				})
				if (entry) {
					entriesWithKeys.push({ key: k, entry })
				}
			}

			// Sort by lastAccessed / timestamp ascending
			entriesWithKeys.sort((a, b) => {
				const timeA = a.entry.lastAccessed || a.entry.timestamp || 0
				const timeB = b.entry.lastAccessed || b.entry.timestamp || 0
				return timeA - timeB
			})

			const countToEvict = Math.max(1, Math.round(entriesWithKeys.length * targetRatio))
			const writeStore = await this.getStore('readwrite')
			let evicted = 0

			for (let i = 0; i < countToEvict && i < entriesWithKeys.length; i++) {
				await new Promise<void>((resolve, reject) => {
					const req = writeStore.delete(entriesWithKeys[i].key)
					req.onsuccess = () => {
						evicted++
						resolve()
					}
					req.onerror = () => reject(req.error)
				})
			}
			return evicted
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB error during evictLRU', e)
			return 0
		}
	}

	async getKeyList(_context?: unknown): Promise<Array<string>> {
		if (!(typeof window !== 'undefined')) return []
		try {
			const store = await this.getStore('readonly')
			const keys = await new Promise<string[]>((resolve, reject) => {
				const req = store.getAllKeys()
				req.onsuccess = () => resolve(req.result as string[])
				req.onerror = () => reject(req.error)
			})
			const prefix = 'cache:'
			return keys
				.filter(key => key.startsWith(prefix))
				.map(key => key.substring(prefix.length))
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB getKeyList failed', e)
			return []
		}
	}

	async get<T>(key: string, context?: unknown): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readonly')
				const data = await new Promise<ICacheEntry<T> | undefined>((resolve, reject) => {
					const req = store.get(prefixedKey)
					req.onsuccess = () => resolve(req.result)
					req.onerror = () => reject(req.error)
				})

				if (data) {
					const now = Date.now()
					if (now - data.timestamp <= data.lifetime) {
						// Update LRU access info with throttling
						const lastWritten = data.lastAccessed || data.timestamp || 0
						if (this.quotaOptions.accessThrottleMs <= 0 || (now - lastWritten >= this.quotaOptions.accessThrottleMs)) {
							data.lastAccessed = now
							data.accessCount = (data.accessCount || 0) + 1
							try {
								const writeStore = await this.getStore('readwrite')
								writeStore.put(data, prefixedKey)
							} catch {
								// Ignored
							}
						}
						return data.data
					} else {
						const writeStore = await this.getStore('readwrite')
						writeStore.delete(prefixedKey)
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error getting key: ' + key, e)
			}
		}

		// Check SSR Payload
		try {
			const payloadData = getSSRPayload(context)

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					if ((typeof window !== 'undefined')) {
						this.set(key, entry.data, entry.lifetime, context)
					}
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB error reading SSR payload for key: ' + key, e)
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		const now = Date.now()
		const entry: ICacheEntry<T> = {
			data,
			timestamp: now,
			lifetime,
			lastAccessed: now,
			accessCount: 1
		}

		if ((typeof window !== 'undefined')) {
			// Proactive quota check
			try {
				const storageEstimate = await this.estimateStorageUsage()
				if (storageEstimate.isNearQuota) {
					await this.evictLRU(0.25)
				}
			} catch {
				// Non-fatal
			}

			try {
				const store = await this.getStore('readwrite')
				await new Promise<void>((resolve, reject) => {
					const req = store.put(entry, prefixedKey)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
				return
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error writing key: ' + key + ', attempting reactive LRU eviction', e)
				try {
					await this.evictLRU(0.35)
					const store = await this.getStore('readwrite')
					await new Promise<void>((resolve, reject) => {
						const req = store.put(entry, prefixedKey)
						req.onsuccess = () => resolve()
						req.onerror = () => reject(req.error)
					})
					return
				} catch (retryError) {
					console.warn('[Katlux Cache] IndexedDB write retry failed after LRU eviction')
					if (this.quotaOptions.fallbackToMemory) {
						console.warn('[Katlux Cache] Falling back to CMemoryCache for key: ' + key)
						await CMemoryCache.getInstance().set(key, data, lifetime, context)
						return
					}
					throw retryError
				}
			}
		} else if (this.quotaOptions.fallbackToMemory) {
			await CMemoryCache.getInstance().set(key, data, lifetime, context)
		}
	}

	async remove(key: string, context?: unknown): Promise<void> {
		const prefixedKey = 'cache:' + key
		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readwrite')
				await new Promise<void>((resolve, reject) => {
					const req = store.delete(prefixedKey)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error deleting key: ' + key, e)
			}
		}
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = extractCachePayloadData(context)
				if (payload && payload[prefixedKey]) {
					Reflect.deleteProperty(payload, prefixedKey)
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, context?: unknown): Promise<void> {
		const fullPrefix = 'cache:' + prefix
		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readwrite')
				const allKeys = await new Promise<string[]>((resolve, reject) => {
					const req = store.getAllKeys()
					req.onsuccess = () => resolve(req.result as string[])
					req.onerror = () => reject(req.error)
				})

				const keysToDelete = allKeys.filter(k => k.startsWith(fullPrefix))

				for (const key of keysToDelete) {
					await new Promise<void>((resolve, reject) => {
						const req = store.delete(key)
						req.onsuccess = () => resolve()
						req.onerror = () => reject(req.error)
					})
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error removing by prefix: ' + prefix, e)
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
				console.warn('[Katlux Cache] IndexedDB error removing prefix from SSR payload: ' + prefix, e)
			}
		}
	}

	async getRemainingTime(key: string, _context?: unknown): Promise<number | null> {
		if ((typeof window !== 'undefined')) {
			try {
				const prefixedKey = 'cache:' + key
				const store = await this.getStore('readonly')
				const entry = await new Promise<ICacheEntry<unknown> | undefined>((resolve, reject) => {
					const req = store.get(prefixedKey)
					req.onsuccess = () => resolve(req.result)
					req.onerror = () => reject(req.error)
				})

				if (!entry) return null
				return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error in getRemainingTime for key: ' + key, e)
				return null
			}
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if (!(typeof window !== 'undefined')) return
		try {
			const prefix = 'cache:'
			const now = Date.now()
			const keysToDelete: string[] = []

			const store = await this.getStore('readwrite')
			const allKeys = await new Promise<string[]>((resolve, reject) => {
				const req = store.getAllKeys()
				req.onsuccess = () => resolve(req.result as string[])
				req.onerror = () => reject(req.error)
			})

			for (const key of allKeys) {
				if (key.startsWith(prefix)) {
					const entry = await new Promise<ICacheEntry<unknown> | undefined>((resolve, reject) => {
						const req = store.get(key)
						req.onsuccess = () => resolve(req.result)
						req.onerror = () => reject(req.error)
					})

					if (entry && now - entry.timestamp > entry.lifetime) {
						keysToDelete.push(key)
					}
				}
			}

			for (const key of keysToDelete) {
				await new Promise<void>((resolve, reject) => {
					const req = store.delete(key)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
			}
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB error during cleanupExpired', e)
		}
	}
}
