import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CIndexedDBCache } from '#providers/CacheProvider/CIndexedDBCache'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'

describe('CIndexedDBCache Quota Guard & LRU Eviction (TASK-007)', () => {
	let cache: CIndexedDBCache

	beforeEach(() => {
		(globalThis as any).allowExpectedWarnings()
		cache = CIndexedDBCache.getInstance('test-quota-store')
		cache.configureQuota({
			maxEntries: 10,
			quotaThresholdRatio: 0.8,
			fallbackToMemory: true
		})
	})

	it('configures and returns quota options correctly', () => {
		cache.configureQuota({ maxEntries: 200, quotaThresholdRatio: 0.7 })
		const options = cache.getQuotaOptions()
		expect(options.maxEntries).toBe(200)
		expect(options.quotaThresholdRatio).toBe(0.7)
		expect(options.fallbackToMemory).toBe(true)
	})

	it('estimates storage usage with navigator.storage if available', async () => {
		const estimateSpy = vi.fn().mockResolvedValue({
			quota: 1000000,
			usage: 850000
		})

		const originalNavigator = globalThis.navigator
		Object.defineProperty(globalThis, 'navigator', {
			value: {
				...originalNavigator,
				storage: { estimate: estimateSpy }
			},
			configurable: true,
			writable: true
		})

		const usage = await cache.estimateStorageUsage()
		expect(usage.quota).toBe(1000000)
		expect(usage.usage).toBe(850000)
		expect(usage.ratio).toBe(0.85)
		expect(usage.isNearQuota).toBe(true)

		Object.defineProperty(globalThis, 'navigator', {
			value: originalNavigator,
			configurable: true,
			writable: true
		})
	})

	it('falls back to memory cache when IndexedDB operations fail', async () => {
		;(globalThis as any).allowExpectedWarnings()
		vi.spyOn(cache as any, 'getStore').mockRejectedValue(new Error('IndexedDB blocked'))

		await cache.set('idb-failed-key', { test: 'data' }, 60000)

		const mem = CMemoryCache.getInstance()
		const fallbackData = await mem.get('idb-failed-key')
		expect(fallbackData).toEqual({ test: 'data' })

		vi.restoreAllMocks()
	})
})
