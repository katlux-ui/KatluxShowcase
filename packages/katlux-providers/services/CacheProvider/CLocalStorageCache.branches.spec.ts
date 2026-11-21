import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CLocalStorageCache } from './CLocalStorageCache'
import { CMemoryCache } from './CMemoryCache'

describe('CLocalStorageCache branch coverage', () => {
	let cache: CLocalStorageCache

	beforeEach(() => {
		localStorage.clear()
		cache = CLocalStorageCache.getInstance()
		cache.configureQuota({
			maxEntries: 1000,
			maxSizeBytes: 4 * 1024 * 1024,
			quotaThresholdRatio: 0.8,
			fallbackToMemory: true,
			accessThrottleMs: 60_000
		})
		vi.spyOn(console, 'warn').mockImplementation(() => {})
	})

	afterEach(() => {
		vi.restoreAllMocks()
		localStorage.clear()
	})

	it('estimateStorageUsage calculates bytes and near-quota status', () => {
		localStorage.setItem('cache:a', JSON.stringify({ data: '12345', timestamp: Date.now(), lifetime: 1000 }))
		localStorage.setItem('noncache:b', 'ignored')
		cache.configureQuota({ maxEntries: 1, quotaThresholdRatio: 0.8 })
		const usage = cache.estimateStorageUsage()
		expect(usage.entryCount).toBe(1)
		expect(usage.totalBytes).toBeGreaterThan(0)
		expect(usage.isNearQuota).toBe(true)
	})

	it('evictLRU evicts oldest entries and handles corrupt JSON entries', () => {
		localStorage.setItem('cache:old', JSON.stringify({ data: 1, timestamp: 100, lifetime: 1000, lastAccessed: 100 }))
		localStorage.setItem('cache:new', JSON.stringify({ data: 2, timestamp: 500, lifetime: 1000, lastAccessed: 500 }))
		localStorage.setItem('cache:corrupt', '{bad-json')

		const evicted = cache.evictLRU(0.5)
		expect(evicted).toBeGreaterThanOrEqual(1)
		expect(localStorage.getItem('cache:new')).not.toBeNull()
	})

	it('getKeyList returns only cache: keys without prefix', async () => {
		localStorage.setItem('cache:k1', '1')
		localStorage.setItem('other:k2', '2')
		expect(await cache.getKeyList()).toEqual(['k1'])
	})

	it('get handles fresh hit with throttled write-back, expired removal, and corrupt JSON', async () => {
		const now = Date.now()
		localStorage.setItem('cache:fresh', JSON.stringify({
			data: 'ok',
			timestamp: now,
			lifetime: 10_000,
			lastAccessed: now - 120_000,
			accessCount: 1
		}))
		expect(await cache.get('fresh')).toBe('ok')
		const updated = JSON.parse(localStorage.getItem('cache:fresh')!)
		expect(updated.accessCount).toBe(2)

		localStorage.setItem('cache:expired', JSON.stringify({ data: 'old', timestamp: now - 10_000, lifetime: 100 }))
		expect(await cache.get('expired')).toBeNull()
		expect(localStorage.getItem('cache:expired')).toBeNull()

		localStorage.setItem('cache:bad', '{not-json')
		expect(await cache.get('bad')).toBeNull()
	})

	it('set triggers proactive eviction when near quota and falls back to CMemoryCache on persistent setItem error', async () => {
		const evictSpy = vi.spyOn(cache, 'evictLRU').mockReturnValue(1)
		cache.configureQuota({ maxEntries: 1, quotaThresholdRatio: 0.5 })
		localStorage.setItem('cache:existing', JSON.stringify({ data: 1, timestamp: Date.now(), lifetime: 1000 }))

		await cache.set('k1', 'v1', 1000)
		expect(evictSpy).toHaveBeenCalled()

		const memSpy = vi.spyOn(CMemoryCache.getInstance(), 'set').mockResolvedValue(undefined)
		vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new Error('QuotaExceededError')
		})

		cache.configureQuota({ fallbackToMemory: true })
		await cache.set('k2', 'v2', 1000)
		expect(memSpy).toHaveBeenCalledWith('k2', 'v2', 1000, undefined)

		cache.configureQuota({ fallbackToMemory: false })
		await expect(cache.set('k3', 'v3', 1000)).rejects.toThrow('QuotaExceededError')
	})
})
