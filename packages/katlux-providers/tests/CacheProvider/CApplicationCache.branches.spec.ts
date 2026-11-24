import { describe, it, expect, beforeEach } from 'vitest'
import { CApplicationCache } from '../../services/CacheProvider/CApplicationCache'

describe('CApplicationCache branch coverage', () => {
	let cache: CApplicationCache

	beforeEach(() => {
		;(CApplicationCache as any).storage?.clear?.()
		cache = CApplicationCache.getInstance()
	})

	it('handles server set overwrite, getRemainingTime, remove, removeByPrefix, and cleanupExpired', async () => {
		const ctx = { event: {} }
		await cache.set('k1', 'v1', 5000, ctx)
		await cache.set('k1', 'v2', 5000, ctx)
		await cache.set('p_1', 'a', 5000, ctx)
		await cache.set('p_2', 'b', 5000, ctx)

		expect(await cache.getRemainingTime('k1', ctx)).toBeGreaterThan(0)
		expect(await cache.getRemainingTime('missing', ctx)).toBeNull()
		expect(await cache.getRemainingTime('k1')).toBeNull()

		await cache.remove('k1', ctx)
		expect(await cache.get('k1', ctx)).toBeNull()

		await cache.removeByPrefix('p_', ctx)
		expect(await cache.get('p_1', ctx)).toBeNull()

		await cache.cleanupExpired(ctx)
	})
})

