import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CLocalStorageCache } from '#providers/CacheProvider/CLocalStorageCache'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'

describe('CLocalStorageCache — branch coverage', () => {
	let cache: CLocalStorageCache

	beforeEach(async () => {
		localStorage.clear()
		await CMemoryCache.getInstance().removeByPrefix('')
		cache = CLocalStorageCache.getInstance()
		cache.configureQuota({
			maxEntries: 1000,
			maxSizeBytes: 4 * 1024 * 1024,
			quotaThresholdRatio: 0.8,
			fallbackToMemory: true,
			accessThrottleMs: 60_000,
		})
	})

	afterEach(() => {
		vi.restoreAllMocks()
		localStorage.clear()
	})

	it('configureQuota and getQuotaOptions update and return options', () => {
		cache.configureQuota({ maxEntries: 50, fallbackToMemory: false })
		const opts = cache.getQuotaOptions()
		expect(opts.maxEntries).toBe(50)
		expect(opts.fallbackToMemory).toBe(false)
	})

	it('estimateStorageUsage counts only cache:* keys and detects near-quota by entryCount', () => {
		localStorage.setItem('other:key', '12345')
		localStorage.setItem('cache:a', JSON.stringify({ data: 'hello', timestamp: Date.now(), lifetime: 10000 }))
		cache.configureQuota({ maxEntries: 1, quotaThresholdRatio: 0.8 })
		const usage = cache.estimateStorageUsage()
		expect(usage.entryCount).toBe(1)
		expect(usage.totalBytes).toBeGreaterThan(0)
		expect(usage.isNearQuota).toBe(true)
	})

	it('estimateStorageUsage returns zeros when window is undefined', () => {
		const origWindow = globalThis.window
		vi.stubGlobal('window', undefined)
		try {
			const usage = cache.estimateStorageUsage()
			expect(usage.totalBytes).toBe(0)
			expect(usage.entryCount).toBe(0)
			expect(usage.isNearQuota).toBe(false)
		} finally {
			vi.stubGlobal('window', origWindow)
		}
	})

	it('evictLRU returns 0 when no cache entries exist', () => {
		expect(cache.evictLRU()).toBe(0)
	})

	it('evictLRU evicts corrupt and oldest entries while preserving newer entries', () => {
		localStorage.setItem('cache:corrupt', '{bad-json')
		localStorage.setItem('cache:old', JSON.stringify({ data: '1', timestamp: 100, lifetime: 100000, lastAccessed: 100, accessCount: 1 }))
		localStorage.setItem('cache:new', JSON.stringify({ data: '2', timestamp: Date.now(), lifetime: 100000, lastAccessed: Date.now(), accessCount: 5 }))

		const evicted = cache.evictLRU(0.5)
		expect(evicted).toBe(2)
		expect(localStorage.getItem('cache:corrupt')).toBeNull()
		expect(localStorage.getItem('cache:old')).toBeNull()
		expect(localStorage.getItem('cache:new')).not.toBeNull()
	})

	it('set falls back to CMemoryCache when localStorage.setItem throws QuotaExceededError', async () => {
		;(globalThis as any).allowExpectedWarnings()
		const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new DOMException('QuotaExceededError', 'QuotaExceededError')
		})
		try {
			cache.configureQuota({ fallbackToMemory: true })
			await cache.set('fallback-key', { ok: true }, 60000)
			expect(await CMemoryCache.getInstance().get('fallback-key')).toEqual({ ok: true })
		} finally {
			spy.mockRestore()
		}
	})

	it('get returns null for missing, corrupt, or expired entries and evicts expired entries', async () => {
		;(globalThis as any).allowExpectedWarnings()
		expect(await cache.get('nonexistent')).toBeNull()

		localStorage.setItem('cache:corrupt-get', 'not-json')
		expect(await cache.get('corrupt-get')).toBeNull()

		localStorage.setItem('cache:expired-get', JSON.stringify({ data: 'old', timestamp: 1, lifetime: 10 }))
		expect(await cache.get('expired-get')).toBeNull()
		expect(localStorage.getItem('cache:expired-get')).toBeNull()
	})

	it('set, get, and remove work for valid entries', async () => {
		await cache.set('k1', { v: 1 }, 60000)
		expect(await cache.get('k1')).toEqual({ v: 1 })
		await cache.remove('k1')
		expect(await cache.get('k1')).toBeNull()
	})

	it('getKeyList returns stripped keys on client and empty on SSR', async () => {
		localStorage.setItem('cache:alpha', '1')
		localStorage.setItem('other:beta', '2')
		expect(await cache.getKeyList()).toEqual(['alpha'])

		vi.stubGlobal('window', undefined)
		try {
			expect(await cache.getKeyList()).toEqual([])
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('get updates access metadata when unthrottled, skips write-back when throttled, and reads SSR payload', async () => {
		cache.configureQuota({ accessThrottleMs: 0 })
		localStorage.setItem('cache:t1', JSON.stringify({ data: 'ok', timestamp: Date.now(), lifetime: 60000, lastAccessed: 0, accessCount: 1 }))
		expect(await cache.get('t1')).toBe('ok')
		const updated = JSON.parse(localStorage.getItem('cache:t1')!)
		expect(updated.accessCount).toBe(2)
		expect(updated.lastAccessed).toBeGreaterThan(0)

		// Throttled access within accessThrottleMs does not rewrite localStorage
		cache.configureQuota({ accessThrottleMs: 60_000 })
		const recentTs = Date.now()
		localStorage.setItem('cache:t2', JSON.stringify({ data: 'ok2', timestamp: recentTs, lifetime: 60000, lastAccessed: recentTs, accessCount: 5 }))
		const setItemSpy = vi.spyOn(localStorage, 'setItem')
		expect(await cache.get('t2')).toBe('ok2')
		expect(setItemSpy).not.toHaveBeenCalled()
		setItemSpy.mockRestore()

		const ctx = {
			payload: {
				data: {
					'cache:ssr1|extra': { data: 'ssr-val', timestamp: Date.now(), lifetime: 60000 },
					'cache:ssr-exp': { data: 'old', timestamp: 1, lifetime: 10 },
				},
			},
		}
		expect(await cache.get('ssr1', ctx)).toBe('ssr-val')
		expect(await cache.get('ssr-exp', ctx)).toBeNull()
	})

	it('set handles nearEntriesLimit proactive eviction, retry failure with fallbackToMemory=false, and SSR fallback', async () => {
		;(globalThis as any).allowExpectedWarnings()
		cache.configureQuota({ maxEntries: 1, quotaThresholdRatio: 0.5 })
		localStorage.setItem('cache:existing', JSON.stringify({ data: 'x', timestamp: 1, lifetime: 60000, lastAccessed: 1 }))
		await cache.set('new-key', { y: 2 }, 60000)
		expect(localStorage.getItem('cache:existing')).toBeNull()
		expect(await cache.get('new-key')).toEqual({ y: 2 })

		const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new DOMException('QuotaExceededError', 'QuotaExceededError')
		})
		try {
			cache.configureQuota({ fallbackToMemory: false })
			await expect(cache.set('fail-key', { z: 3 }, 60000)).rejects.toThrow(/QuotaExceededError/)
			expect(await CMemoryCache.getInstance().get('fail-key')).toBeNull()
		} finally {
			spy.mockRestore()
		}

		// SSR set with fallbackToMemory delegates to CMemoryCache (writes to SSR payload, never server heap)
		vi.stubGlobal('window', undefined)
		cache.configureQuota({ fallbackToMemory: true })
		const ssrCtx: any = { payload: { data: {} } }
		try {
			await cache.set('ssr-mem', { m: 1 }, 60000, ssrCtx)
			expect(ssrCtx.payload.data['cache:ssr-mem']?.data).toEqual({ m: 1 })
		} finally {
			vi.unstubAllGlobals()
		}
		expect(await CMemoryCache.getInstance().get('ssr-mem')).toBeNull()
	})

	it('removeByPrefix, getRemainingTime, and cleanupExpired cover client and SSR branches', async () => {
		;(globalThis as any).allowExpectedWarnings()
		localStorage.setItem('cache:grp:1', JSON.stringify({ data: 1, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:grp:2', JSON.stringify({ data: 2, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:keep', JSON.stringify({ data: 3, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:expired', JSON.stringify({ data: 4, timestamp: 1, lifetime: 10 }))
		localStorage.setItem('cache:corrupt', '{bad')

		const rem = await cache.getRemainingTime('grp:1')
		expect(rem).toBeGreaterThan(0)
		expect(rem).toBeLessThanOrEqual(60000)
		expect(await cache.getRemainingTime('missing')).toBeNull()
		expect(await cache.getRemainingTime('corrupt')).toBeNull()

		await cache.removeByPrefix('grp:')
		expect(localStorage.getItem('cache:grp:1')).toBeNull()
		expect(localStorage.getItem('cache:grp:2')).toBeNull()
		expect(localStorage.getItem('cache:keep')).not.toBeNull()

		await cache.cleanupExpired()
		expect(localStorage.getItem('cache:expired')).toBeNull()
		expect(localStorage.getItem('cache:corrupt')).toBeNull()
		expect(localStorage.getItem('cache:keep')).not.toBeNull()

		vi.stubGlobal('window', undefined)
		try {
			const ctx = { payload: { data: { 'cache:a': 1, 'cache:b:1': 2, 'cache:keep': 3 } } }
			await cache.remove('a', ctx)
			expect(ctx.payload.data['cache:a']).toBeUndefined()
			expect(ctx.payload.data['cache:keep']).toBe(3)
			await cache.removeByPrefix('b:', ctx)
			expect(ctx.payload.data['cache:b:1']).toBeUndefined()
			expect(ctx.payload.data['cache:keep']).toBe(3)
			expect(await cache.getRemainingTime('keep')).toBeNull()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
