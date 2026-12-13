import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CIndexedDBCache } from '#providers/CacheProvider/CIndexedDBCache'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'
import { KatluxIndexedDB } from '#providers/CacheProvider/KatluxIndexedDB'

describe('CIndexedDBCache — branch coverage', () => {
	let cache: CIndexedDBCache

	beforeEach(async () => {
		await CMemoryCache.getInstance().removeByPrefix('')
		await (globalThis as any).allowExpectedWarnings(async () => {
			cache = CIndexedDBCache.getInstance('test-store')
			await new Promise(r => setTimeout(r, 0))
		})
		cache.configureQuota({
			maxEntries: 100,
			maxSizeBytes: 1024 * 1024,
			quotaThresholdRatio: 0.8,
			fallbackToMemory: true,
			accessThrottleMs: 60_000,
		})
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('getInstance returns singleton for default and named stores', async () => {
		await (globalThis as any).allowExpectedWarnings(async () => {
			const def1 = CIndexedDBCache.getInstance()
			const def2 = CIndexedDBCache.getInstance('cache')
			expect(def1).toBe(def2)
			const named = CIndexedDBCache.getInstance('test-store')
			expect(named).toBe(cache)
			await new Promise(r => setTimeout(r, 10))
		})
	})

	it('configureQuota and getQuotaOptions update and return options', () => {
		cache.configureQuota({ maxEntries: 42, fallbackToMemory: false })
		const opts = cache.getQuotaOptions()
		expect(opts.maxEntries).toBe(42)
		expect(opts.fallbackToMemory).toBe(false)
	})

	it('estimateStorageUsage returns zeros when window is undefined', async () => {
		vi.stubGlobal('window', undefined)
		try {
			const res = await cache.estimateStorageUsage()
			expect(res).toEqual({ quota: 0, usage: 0, ratio: 0, isNearQuota: false })
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('estimateStorageUsage detects near-quota via store.count and navigator.storage.estimate', async () => {
		const mockStore: any = {
			count: () => {
				const req: any = {}
				setTimeout(() => req.onsuccess?.(), 0)
				Object.defineProperty(req, 'result', { get: () => 90 })
				return req
			},
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore)
		vi.stubGlobal('navigator', {
			storage: {
				estimate: vi.fn().mockResolvedValue({ quota: 100, usage: 90 }),
			},
		})
		try {
			const res = await cache.estimateStorageUsage()
			expect(res.isNearQuota).toBe(true)
			expect(res.ratio).toBe(0.9)
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('evictLRU returns 0 when window is undefined or no cache keys exist', async () => {
		vi.stubGlobal('window', undefined)
		try {
			expect(await cache.evictLRU()).toBe(0)
		} finally {
			vi.unstubAllGlobals()
		}

		const mockStore: any = {
			getAllKeys: () => {
				const req: any = { result: ['other:1'] }
				setTimeout(() => req.onsuccess?.(), 0)
				return req
			},
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore)
		expect(await cache.evictLRU()).toBe(0)
	})

	it('evictLRU sorts by lastAccessed/timestamp, deletes oldest entries, and handles errors', async () => {
		const deleted: string[] = []
		const entries: Record<string, any> = {
			'cache:old': { data: 1, timestamp: 100, lastAccessed: 100, lifetime: 10000 },
			'cache:new': { data: 2, timestamp: 500, lastAccessed: 500, lifetime: 10000 },
		}
		const makeReq = (result: any) => {
			const req: any = { result }
			setTimeout(() => req.onsuccess?.(), 0)
			return req
		}
		const mockStore: any = {
			getAllKeys: () => makeReq(['cache:old', 'cache:new']),
			get: (k: string) => makeReq(entries[k]),
			delete: (k: string) => {
				deleted.push(k)
				return makeReq(undefined)
			},
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue(mockStore)
		const evicted = await cache.evictLRU(0.5)
		expect(evicted).toBe(1)
		expect(deleted).toEqual(['cache:old'])

		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('idb fail'))
		expect(await (globalThis as any).allowExpectedWarnings(() => cache.evictLRU())).toBe(0)
	})

	it('getKeyList returns stripped keys, empty on error or SSR', async () => {
		const makeReq = (result: any) => {
			const req: any = { result }
			setTimeout(() => req.onsuccess?.(), 0)
			return req
		}
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			getAllKeys: () => makeReq(['cache:a', 'other:b', 'cache:c']),
		} as any)
		expect(await cache.getKeyList()).toEqual(['a', 'c'])

		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('fail'))
		expect(await (globalThis as any).allowExpectedWarnings(() => cache.getKeyList())).toEqual([])

		vi.stubGlobal('window', undefined)
		try {
			expect(await cache.getKeyList()).toEqual([])
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('get handles valid throttled/unthrottled, expired, error, and SSR payload', async () => {
		const putSpy = vi.fn()
		const delSpy = vi.fn()
		const makeReq = (result: any) => {
			const req: any = { result }
			setTimeout(() => req.onsuccess?.(), 0)
			return req
		}

		// Valid entry with accessThrottleMs <= 0 -> updates lastAccessed & increments accessCount
		cache.configureQuota({ accessThrottleMs: 0 })
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			get: () => makeReq({ data: 'v1', timestamp: Date.now(), lifetime: 60000, lastAccessed: 0, accessCount: 1 }),
			put: (val: any, k: string) => { putSpy(val, k); return makeReq(undefined) },
			delete: (k: string) => { delSpy(k); return makeReq(undefined) },
		} as any)
		expect(await cache.get('k1')).toBe('v1')
		expect(putSpy).toHaveBeenCalledTimes(1)
		expect(putSpy).toHaveBeenCalledWith(
			expect.objectContaining({ data: 'v1', accessCount: 2 }),
			'cache:k1'
		)
		expect(putSpy.mock.calls[0][0].lastAccessed).toBeGreaterThan(0)

		// Throttled access within accessThrottleMs skips write-back put
		putSpy.mockClear()
		cache.configureQuota({ accessThrottleMs: 60_000 })
		const recentTs = Date.now()
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			get: () => makeReq({ data: 'v-throttled', timestamp: recentTs, lifetime: 60000, lastAccessed: recentTs, accessCount: 3 }),
			put: (val: any, k: string) => { putSpy(val, k); return makeReq(undefined) },
		} as any)
		expect(await cache.get('k-throttled')).toBe('v-throttled')
		expect(putSpy).not.toHaveBeenCalled()

		// Expired entry -> deletes
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			get: () => makeReq({ data: 'old', timestamp: 1, lifetime: 10 }),
			delete: (k: string) => { delSpy(k); return makeReq(undefined) },
		} as any)
		expect(await cache.get('k-exp')).toBeNull()
		expect(delSpy).toHaveBeenCalledWith('cache:k-exp')

		// SSR payload fallback when IDB throws
		;(globalThis as any).allowExpectedWarnings()
		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('idb down'))
		const ctx = {
			payload: {
				data: {
					'cache:ssr-ok': { data: 'from-ssr', timestamp: Date.now(), lifetime: 60000 },
					'cache:ssr-exp': { data: 'expired', timestamp: 1, lifetime: 10 },
				},
			},
		}
		expect(await cache.get('ssr-ok', ctx)).toBe('from-ssr')
		expect(await cache.get('ssr-exp', ctx)).toBeNull()
	})

	it('set handles normal write, proactive eviction, reactive eviction, and fallbackToMemory', async () => {
		const makeReq = (result?: any) => {
			const req: any = { result }
			setTimeout(() => req.onsuccess?.(), 0)
			return req
		}
		const putSpy = vi.fn()
		vi.spyOn(cache, 'estimateStorageUsage').mockResolvedValue({ quota: 100, usage: 90, ratio: 0.9, isNearQuota: true })
		const evictSpy = vi.spyOn(cache, 'evictLRU').mockResolvedValue(1)
		vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			put: (entry: any, key: string) => { putSpy(entry, key); return makeReq() },
		} as any)

		await cache.set('k1', { a: 1 }, 60000)
		expect(evictSpy).toHaveBeenCalledWith(0.25)
		expect(putSpy).toHaveBeenCalledWith(
			expect.objectContaining({ data: { a: 1 }, lifetime: 60000, accessCount: 1 }),
			'cache:k1'
		)

		// Put fails -> reactive eviction (0.35) + fallbackToMemory stores value in CMemoryCache
		;(globalThis as any).allowExpectedWarnings()
		evictSpy.mockClear()
		vi.spyOn(KatluxIndexedDB, 'getStore').mockRejectedValue(new Error('quota'))
		cache.configureQuota({ fallbackToMemory: true })
		await cache.set('k-mem', { b: 2 }, 60000)
		expect(evictSpy).toHaveBeenCalledWith(0.35)
		expect(await CMemoryCache.getInstance().get('k-mem')).toEqual({ b: 2 })

		cache.configureQuota({ fallbackToMemory: false })
		await expect(cache.set('k-fail', { c: 3 }, 60000)).rejects.toThrow('quota')
		expect(await CMemoryCache.getInstance().get('k-fail')).toBeNull()

		// SSR set with fallbackToMemory delegates to CMemoryCache (writes to SSR payload, never server heap)
		vi.stubGlobal('window', undefined)
		cache.configureQuota({ fallbackToMemory: true })
		const ssrCtx: any = { payload: { data: {} } }
		try {
			await cache.set('k-ssr', { d: 4 }, 60000, ssrCtx)
			expect(ssrCtx.payload.data['cache:k-ssr']?.data).toEqual({ d: 4 })
		} finally {
			vi.unstubAllGlobals()
		}
		expect(await CMemoryCache.getInstance().get('k-ssr')).toBeNull()
	})

	it('remove, removeByPrefix, getRemainingTime, and cleanupExpired cover client and SSR branches', async () => {
		const makeReq = (result?: any) => {
			const req: any = { result }
			setTimeout(() => req.onsuccess?.(), 0)
			return req
		}
		const deleted: string[] = []
		const now = Date.now()
		const getStoreSpy = vi.spyOn(KatluxIndexedDB, 'getStore').mockResolvedValue({
			delete: (k: string) => { deleted.push(k); return makeReq() },
			getAllKeys: () => makeReq(['cache:p:1', 'cache:p:2', 'cache:other']),
			get: (k: string) => makeReq(
				k === 'cache:p:1'
					? { data: 1, timestamp: 1, lifetime: 10 }
					: k === 'cache:p:2'
						? { data: 2, timestamp: now, lifetime: 60000 }
						: undefined
			),
		} as any)

		await cache.remove('x')
		expect(deleted).toEqual(['cache:x'])

		deleted.length = 0
		await cache.removeByPrefix('p:')
		expect(deleted).toEqual(['cache:p:1', 'cache:p:2'])
		expect(deleted).not.toContain('cache:other')

		const remaining = await cache.getRemainingTime('p:2')
		expect(remaining).toBeGreaterThan(0)
		expect(remaining).toBeLessThanOrEqual(60000)
		expect(await cache.getRemainingTime('missing')).toBeNull()

		deleted.length = 0
		await cache.cleanupExpired()
		expect(deleted).toEqual(['cache:p:1'])

		// SSR branches
		getStoreSpy.mockClear()
		vi.stubGlobal('window', undefined)
		try {
			const ctx = {
				payload: {
					data: {
						'cache:x': { data: 1 },
						'cache:p:1': { data: 2 },
						'cache:keep': { data: 3 },
					},
				},
			}
			await cache.remove('x', ctx)
			expect(ctx.payload.data['cache:x']).toBeUndefined()
			expect(ctx.payload.data['cache:keep']).toEqual({ data: 3 })
			await cache.removeByPrefix('p:', ctx)
			expect(ctx.payload.data['cache:p:1']).toBeUndefined()
			expect(ctx.payload.data['cache:keep']).toEqual({ data: 3 })
			expect(await cache.getRemainingTime('p:2')).toBeNull()
			await cache.cleanupExpired()
			expect(getStoreSpy).not.toHaveBeenCalled()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
