import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CLocalStorageCache } from '#providers/CacheProvider/CLocalStorageCache'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'

describe('CLocalStorageCache Quota Guard & LRU Eviction (TASK-007)', () => {
	let cache: CLocalStorageCache

	beforeEach(async () => {
		localStorage.clear()
		cache = CLocalStorageCache.getInstance()
		cache.configureQuota({
			maxEntries: 10,
			maxSizeBytes: 50000,
			quotaThresholdRatio: 0.8,
			fallbackToMemory: true
		})
	})

	it('tracks lastAccessed and accessCount on get()', async () => {
		cache.configureQuota({ accessThrottleMs: 0 })
		await cache.set('item1', { name: 'Alice' }, 10000)
		const storedRawBefore = localStorage.getItem('cache:item1')
		expect(storedRawBefore).toBeTruthy()
		const parsedBefore = JSON.parse(storedRawBefore!)
		const initialAccess = parsedBefore.lastAccessed

		// Wait 15ms to guarantee timestamp advance
		await new Promise(r => setTimeout(r, 15))

		const data = await cache.get('item1')
		expect(data).toEqual({ name: 'Alice' })

		const storedRawAfter = localStorage.getItem('cache:item1')
		const parsedAfter = JSON.parse(storedRawAfter!)
		expect(parsedAfter.lastAccessed).toBeGreaterThanOrEqual(initialAccess)
		expect(parsedAfter.accessCount).toBeGreaterThanOrEqual(2)
	})

	it('evicts least recently used items when evictLRU is invoked', async () => {
		// Set 3 items with distinct timestamps
		await cache.set('oldest', 'value-old', 60000)
		await new Promise(r => setTimeout(r, 20))
		await cache.set('middle', 'value-mid', 60000)
		await new Promise(r => setTimeout(r, 20))
		await cache.set('newest', 'value-new', 60000)

		// Access oldest so its lastAccessed becomes the newest
		await new Promise(r => setTimeout(r, 20))
		await cache.get('oldest')

		// Now middle is the least recently accessed
		const evictedCount = cache.evictLRU(0.25)
		expect(evictedCount).toBe(1)

		// Middle should be evicted
		expect(await cache.get('middle')).toBeNull()
		// Oldest and newest should still exist
		expect(await cache.get('oldest')).toBe('value-old')
		expect(await cache.get('newest')).toBe('value-new')
	})

	it('proactively evicts items when maxEntries threshold is approached', async () => {
		cache.configureQuota({ maxEntries: 4, quotaThresholdRatio: 0.75 })

		// Add items up to threshold
		await cache.set('k1', 'val1', 60000)
		await cache.set('k2', 'val2', 60000)
		await cache.set('k3', 'val3', 60000)
		await cache.set('k4', 'val4', 60000)
		await cache.set('k5', 'val5', 60000)

		const keyList = await cache.getKeyList()
		// Should have kept entries bounded within maxEntries
		expect(keyList.length).toBeLessThanOrEqual(4)
	})

	it('reactively evicts on simulated QuotaExceededError and retries successfully', async () => {
		;(globalThis as any).allowExpectedWarnings()
		await cache.set('existing1', 'data1', 60000)
		await cache.set('existing2', 'data2', 60000)

		const originalSetItem = localStorage.setItem.bind(localStorage)
		let attempts = 0

		// Mock localStorage.setItem directly (happy-dom instance method)
		vi.spyOn(localStorage, 'setItem').mockImplementation((key: string, value: string) => {
			if (key === 'cache:heavyItem' && attempts === 0) {
				attempts++
				const error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
				throw error
			}
			return originalSetItem(key, value)
		})

		await cache.set('heavyItem', 'heavyPayload', 60000)

		expect(attempts).toBe(1)
		expect(await cache.get('heavyItem')).toBe('heavyPayload')

		vi.restoreAllMocks()
	})

	it('gracefully falls back to CMemoryCache when storage repeatedly fails', async () => {
		;(globalThis as any).allowExpectedWarnings()
		// Mock localStorage.setItem to persistently throw QuotaExceededError
		const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
			throw new DOMException('Storage quota reached', 'QuotaExceededError')
		})

		await cache.set('unwriteable', { secret: 42 }, 60000)

		// It failed localStorage, but fallback writes to CMemoryCache
		const memCache = CMemoryCache.getInstance()
		const fallbackValue = await memCache.get('unwriteable')
		expect(fallbackValue).toEqual({ secret: 42 })

		spy.mockRestore()
	})

	it('throttles localStorage.setItem writes during rapid reads within accessThrottleMs (DEBT-024)', async () => {
		cache.configureQuota({ accessThrottleMs: 60000 })
		await cache.set('throttled-item', { value: 123 }, 60000)

		const setItemSpy = vi.spyOn(localStorage, 'setItem')

		// Read 10 times in rapid succession
		for (let i = 0; i < 10; i++) {
			const res = await cache.get('throttled-item')
			expect(res).toEqual({ value: 123 })
		}

		// Zero disk writes triggered by get() due to 60s throttle!
		expect(setItemSpy).not.toHaveBeenCalled()

		setItemSpy.mockRestore()
	})
})
