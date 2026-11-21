import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CIndexedDBCache } from './CIndexedDBCache'
import { KatluxIndexedDB } from './KatluxIndexedDB'
import { CMemoryCache } from './CMemoryCache'

describe('CIndexedDBCache branch coverage', () => {
	let cache: CIndexedDBCache

	beforeEach(() => {
		cache = CIndexedDBCache.getInstance('test-store-' + Math.random().toString(36).slice(2))
		vi.spyOn(console, 'warn').mockImplementation(() => {})
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('getInstance returns singleton for default storeName and distinct instances for named stores', () => {
		const a = CIndexedDBCache.getInstance()
		const b = CIndexedDBCache.getInstance('cache')
		expect(a).toBe(b)
		const c = CIndexedDBCache.getInstance('other-store')
		expect(c).not.toBe(a)
	})

	it('configureQuota and getQuotaOptions update and return options', () => {
		cache.configureQuota({ maxEntries: 42, accessThrottleMs: 0 })
		expect(cache.getQuotaOptions().maxEntries).toBe(42)
		expect(cache.getQuotaOptions().accessThrottleMs).toBe(0)
	})

	it('estimateStorageUsage handles store count and navigator.storage.estimate', async () => {
		const mockStore = {
			count: vi.fn(() => {
				const req: any = {}
				setTimeout(() => { req.result = 90; req.onsuccess?.() }, 0)
				return req
			})
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore as any)
		cache.configureQuota({ maxEntries: 100, quotaThresholdRatio: 0.8, maxSizeBytes: 1000 })

		const origStorage = navigator.storage
		Object.defineProperty(navigator, 'storage', {
			configurable: true,
			value: { estimate: vi.fn().mockResolvedValue({ quota: 1000, usage: 900 }) }
		})

		const res = await cache.estimateStorageUsage()
		expect(res.isNearQuota).toBe(true)
		expect(res.ratio).toBe(0.9)

		Object.defineProperty(navigator, 'storage', { configurable: true, value: origStorage })
	})

	it('estimateStorageUsage handles store error and estimate error gracefully', async () => {
		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('db fail'))
		const res = await cache.estimateStorageUsage()
		expect(res.isNearQuota).toBe(false)
	})

	it('evictLRU returns 0 when no cache keys or on error', async () => {
		const mockStore = {
			getAllKeys: vi.fn(() => {
				const req: any = {}
				setTimeout(() => { req.result = ['other:1']; req.onsuccess?.() }, 0)
				return req
			})
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore as any)
		expect(await cache.evictLRU()).toBe(0)

		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('fail'))
		expect(await cache.evictLRU()).toBe(0)
	})

	it('evictLRU sorts and deletes oldest entries', async () => {
		const entries: Record<string, any> = {
			'cache:a': { data: 1, timestamp: 100, lifetime: 1000, lastAccessed: 100 },
			'cache:b': { data: 2, timestamp: 200, lifetime: 1000, lastAccessed: 200 }
		}
		const deleted: string[] = []
		const mockStore = {
			getAllKeys: vi.fn(() => {
				const req: any = {}
				setTimeout(() => { req.result = ['cache:a', 'cache:b']; req.onsuccess?.() }, 0)
				return req
			}),
			get: vi.fn((k: string) => {
				const req: any = {}
				setTimeout(() => { req.result = entries[k]; req.onsuccess?.() }, 0)
				return req
			}),
			delete: vi.fn((k: string) => {
				deleted.push(k)
				const req: any = {}
				setTimeout(() => { req.onsuccess?.() }, 0)
				return req
			})
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore as any)
		const evicted = await cache.evictLRU(0.5)
		expect(evicted).toBe(1)
		expect(deleted).toEqual(['cache:a'])
	})

	it('getKeyList returns stripped keys and handles errors', async () => {
		const mockStore = {
			getAllKeys: vi.fn(() => {
				const req: any = {}
				setTimeout(() => { req.result = ['cache:k1', 'other:k2']; req.onsuccess?.() }, 0)
				return req
			})
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore as any)
		expect(await cache.getKeyList()).toEqual(['k1'])

		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('fail'))
		expect(await cache.getKeyList()).toEqual([])
	})

	it('get returns fresh data, updates access meta, and deletes expired data', async () => {
		const now = Date.now()
		const freshEntry = { data: 'hello', timestamp: now, lifetime: 10_000, lastAccessed: now - 120_000 }
		const putMock = vi.fn()
		const deleteMock = vi.fn()
		const mockStore = {
			get: vi.fn((k: string) => {
				const req: any = {}
				setTimeout(() => {
					req.result = k === 'cache:fresh' ? freshEntry : { data: 'old', timestamp: now - 20_000, lifetime: 1000 }
					req.onsuccess?.()
				}, 0)
				return req
			}),
			put: putMock,
			delete: deleteMock
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore as any)

		expect(await cache.get('fresh')).toBe('hello')
		expect(putMock).toHaveBeenCalled()

		expect(await cache.get('expired')).toBeNull()
		expect(deleteMock).toHaveBeenCalledWith('cache:expired')
	})

	it('set falls back to CMemoryCache when IndexedDB write and retry both fail', async () => {
		vi.spyOn(cache, 'estimateStorageUsage').mockResolvedValue({ quota: 100, usage: 95, ratio: 0.95, isNearQuota: true })
		vi.spyOn(cache, 'evictLRU').mockResolvedValue(0)
		const memSpy = vi.spyOn(CMemoryCache.getInstance(), 'set').mockResolvedValue(undefined)
		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('quota'))

		cache.configureQuota({ fallbackToMemory: true })
		await cache.set('k', 'v', 1000)
		expect(memSpy).toHaveBeenCalledWith('k', 'v', 1000, undefined)

		cache.configureQuota({ fallbackToMemory: false })
		await expect(cache.set('k', 'v', 1000)).rejects.toThrow('quota')
	})
})

