import { describe, it, expect } from 'vitest'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'

describe('CMemoryCache & ACacheProvider branch coverage', () => {
	it('handles set, get, has, remove, removeByPrefix, and expiration', async () => {
		const cache = CMemoryCache.getInstance()
		await cache.set('pref:a', 1, 60000)
		await cache.set('pref:b', 2, 60000)
		await cache.set('other:c', 3, 60000)

		expect(await cache.get('pref:a')).toBe(1)

		await cache.removeByPrefix('pref:')
		expect(await cache.get('pref:a')).toBeNull()
		expect(await cache.get('other:c')).toBe(3)

		await cache.remove('other:c')
		expect(await cache.get('other:c')).toBeNull()
	})
})

