import { describe, it, expect, beforeEach } from 'vitest'
import { CApplicationCache } from '#providers/CacheProvider/CApplicationCache'

describe('CApplicationCache branch coverage', () => {
	let cache: CApplicationCache

	beforeEach(() => {
		CApplicationCache.clear()
		cache = CApplicationCache.getInstance()
	})

	it('handles server set overwrite, getKeyList, getRemainingTime, remove, removeByPrefix, expiration, and cleanupExpired', async () => {
		const ctx = { event: {} }
		await cache.set('k1', 'v1', 5000, ctx)
		await cache.set('k1', 'v2', 5000, ctx)
		await cache.set('p_1', 'a', 5000, ctx)
		await cache.set('p_2', 'b', 5000, ctx)
		await cache.set('keep', 'stay', 5000, ctx)

		// Overwrite replaces value and preserves key list on server; client context returns empty/null
		expect(await cache.get('k1', ctx)).toBe('v2')
		expect(await cache.get('k1')).toBeNull()
		expect(await cache.getKeyList(ctx)).toEqual(['p_1', 'p_2', 'keep', 'k1'])
		expect(await cache.getKeyList()).toEqual([])

		const remaining = await cache.getRemainingTime('k1', ctx)
		expect(remaining).toBeGreaterThan(0)
		expect(remaining).toBeLessThanOrEqual(5000)
		expect(await cache.getRemainingTime('missing', ctx)).toBeNull()
		expect(await cache.getRemainingTime('k1')).toBeNull()

		await cache.remove('k1', ctx)
		expect(await cache.get('k1', ctx)).toBeNull()
		expect(await cache.get('keep', ctx)).toBe('stay')

		await cache.removeByPrefix('p_', ctx)
		expect(await cache.get('p_1', ctx)).toBeNull()
		expect(await cache.get('p_2', ctx)).toBeNull()
		expect(await cache.get('keep', ctx)).toBe('stay')

		// Seed expired entries: lazy eviction on get + sweep via cleanupExpired
		const now = Date.now()
		CApplicationCache.getSnapshot().set('cache:lazy_exp', { data: 'old1', timestamp: now - 10000, lifetime: 1000 })
		CApplicationCache.getSnapshot().set('cache:sweep_exp', { data: 'old2', timestamp: now - 10000, lifetime: 1000 })
		expect(await cache.getRemainingTime('sweep_exp', ctx)).toBe(0)
		expect(await cache.get('lazy_exp', ctx)).toBeNull()
		expect(CApplicationCache.getSnapshot().has('cache:lazy_exp')).toBe(false)

		await cache.cleanupExpired(ctx)
		expect(CApplicationCache.getSnapshot().has('cache:sweep_exp')).toBe(false)
		expect(await cache.get('keep', ctx)).toBe('stay')
	})
})

