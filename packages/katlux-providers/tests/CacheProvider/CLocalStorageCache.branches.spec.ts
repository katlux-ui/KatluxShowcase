import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CLocalStorageCache } from '../../services/CacheProvider/CLocalStorageCache'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'

describe('CLocalStorageCache — branch coverage', () => {
	let cache: CLocalStorageCache

	beforeEach(() => {
		localStorage.clear()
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

	it('evictLRU evicts corrupt and oldest entries', () => {
		localStorage.setItem('cache:corrupt', '{bad-json')
		localStorage.setItem('cache:old', JSON.stringify({ data: '1', timestamp: 100, lifetime: 100000, lastAccessed: 100, accessCount: 1 }))
		localStorage.setItem('cache:new', JSON.stringify({ data: '2', timestamp: Date.now(), lifetime: 100000, lastAccessed: Date.now(), accessCount: 5 }))

		const evicted = cache.evictLRU(0.5)
		expect(evicted).toBeGreaterThanOrEqual(1)
	})

	it('set handles localStorage.setItem throwing QuotaExceededError without throwing', async () => {
		const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new DOMException('QuotaExceededError', 'QuotaExceededError')
		})
		try {
			cache.configureQuota({ fallbackToMemory: true })
			await expect(cache.set('fallback-key', { ok: true }, 60000)).resolves.not.toThrow()
		} finally {
			spy.mockRestore()
		}
	})

	it('get returns null for missing, corrupt, or expired entries', async () => {
		expect(await cache.get('nonexistent')).toBeNull()

		localStorage.setItem('cache:corrupt-get', 'not-json')
		expect(await cache.get('corrupt-get')).toBeNull()

		localStorage.setItem('cache:expired-get', JSON.stringify({ data: 'old', timestamp: 1, lifetime: 10 }))
		expect(await cache.get('expired-get')).toBeNull()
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

	it('get updates access metadata when accessThrottleMs <= 0 and reads SSR payload', async () => {
		cache.configureQuota({ accessThrottleMs: 0 })
		localStorage.setItem('cache:t1', JSON.stringify({ data: 'ok', timestamp: Date.now(), lifetime: 60000, lastAccessed: 0, accessCount: 1 }))
		expect(await cache.get('t1')).toBe('ok')
		const updated = JSON.parse(localStorage.getItem('cache:t1')!)
		expect(updated.accessCount).toBe(2)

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

	it('set handles nearEntriesLimit, retry failure with fallbackToMemory=false, and SSR fallback', async () => {
		cache.configureQuota({ maxEntries: 1, quotaThresholdRatio: 0.5 })
		localStorage.setItem('cache:existing', JSON.stringify({ data: 'x', timestamp: 1, lifetime: 60000 }))
		await cache.set('new-key', { y: 2 }, 60000)

		const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new DOMException('QuotaExceededError', 'QuotaExceededError')
		})
		try {
			cache.configureQuota({ fallbackToMemory: false })
			await expect(cache.set('fail-key', { z: 3 }, 60000)).rejects.toThrow()
		} finally {
			spy.mockRestore()
		}

		vi.stubGlobal('window', undefined)
		cache.configureQuota({ fallbackToMemory: true })
		try {
			await expect(cache.set('ssr-mem', { m: 1 }, 60000)).resolves.not.toThrow()
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('removeByPrefix, getRemainingTime, and cleanupExpired cover client and SSR branches', async () => {
		localStorage.setItem('cache:grp:1', JSON.stringify({ data: 1, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:grp:2', JSON.stringify({ data: 2, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:keep', JSON.stringify({ data: 3, timestamp: Date.now(), lifetime: 60000 }))
		localStorage.setItem('cache:expired', JSON.stringify({ data: 4, timestamp: 1, lifetime: 10 }))
		localStorage.setItem('cache:corrupt', '{bad')

		expect(await cache.getRemainingTime('grp:1')).toBeGreaterThan(0)
		expect(await cache.getRemainingTime('missing')).toBeNull()
		expect(await cache.getRemainingTime('corrupt')).toBeNull()

		await cache.removeByPrefix('grp:')
		expect(localStorage.getItem('cache:grp:1')).toBeNull()
		expect(localStorage.getItem('cache:keep')).not.toBeNull()

		await cache.cleanupExpired()
		expect(localStorage.getItem('cache:expired')).toBeNull()
		expect(localStorage.getItem('cache:corrupt')).toBeNull()
		expect(localStorage.getItem('cache:keep')).not.toBeNull()

		vi.stubGlobal('window', undefined)
		try {
			const ctx = { payload: { data: { 'cache:a': 1, 'cache:b:1': 2 } } }
			await cache.remove('a', ctx)
			expect(ctx.payload.data['cache:a']).toBeUndefined()
			await cache.removeByPrefix('b:', ctx)
			expect(ctx.payload.data['cache:b:1']).toBeUndefined()
			expect(await cache.getRemainingTime('keep')).toBeNull()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
