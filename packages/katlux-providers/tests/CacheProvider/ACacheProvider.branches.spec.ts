import { describe, it, expect, afterEach, vi } from 'vitest'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'

describe('CMemoryCache & ACacheProvider branch coverage', () => {
	afterEach(async () => {
		await CMemoryCache.getInstance().removeByPrefix('')
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	it('ACacheProvider constructor triggers cleanupExpired on initialization via CMemoryCache', async () => {
		vi.resetModules()
		const { CMemoryCache: FreshMemoryCache } = await import('../../services/CacheProvider/CMemoryCache')
		const cleanupSpy = vi.spyOn(FreshMemoryCache.prototype, 'cleanupExpired')

		const instance = FreshMemoryCache.getInstance()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		expect(await instance.getKeyList()).toEqual([])
	})

	it('handles set, get, getKeyList, getRemainingTime, remove, removeByPrefix, and expiration', async () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

		const cache = CMemoryCache.getInstance()
		await cache.set('pref:a', 1, 60000)
		await cache.set('pref:b', 2, 60000)
		await cache.set('other:c', 3, 60000)

		expect(await cache.get('pref:a')).toBe(1)
		expect(await cache.get('pref:b')).toBe(2)
		expect(await cache.getKeyList()).toEqual(['pref:a', 'pref:b', 'other:c'])

		const remaining = await cache.getRemainingTime('pref:a')
		expect(remaining).toBe(60000)
		expect(await cache.getRemainingTime('nonexistent')).toBeNull()

		await cache.removeByPrefix('pref:')
		expect(await cache.get('pref:a')).toBeNull()
		expect(await cache.get('pref:b')).toBeNull()
		expect(await cache.get('other:c')).toBe(3)
		expect(await cache.getKeyList()).toEqual(['other:c'])

		// Expiration evicts entry lazily on get and via cleanupExpired
		await cache.set('expiring:get', 'stale1', 1000)
		await cache.set('expiring:sweep', 'stale2', 1000)
		vi.advanceTimersByTime(1500)

		expect(await cache.get('expiring:get')).toBeNull()
		await cache.cleanupExpired()
		expect(await cache.getKeyList()).toEqual(['other:c'])

		await cache.remove('other:c')
		expect(await cache.get('other:c')).toBeNull()
		expect(await cache.getKeyList()).toEqual([])
	})
})

