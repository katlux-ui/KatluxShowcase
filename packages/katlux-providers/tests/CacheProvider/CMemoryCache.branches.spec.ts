import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'
import * as hydration from '#providers/hydration'

describe('CMemoryCache branch coverage', () => {
	let cache: CMemoryCache

	beforeEach(() => {
		;(CMemoryCache as any).instance = null
		;(CMemoryCache as any)._storage = null
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('hydrates from SSR payload on construction and handles errors', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:hydrated': { data: 'val', timestamp: Date.now(), lifetime: 10000 },
			'cache:invalid': { data: 'no-lifetime', timestamp: Date.now() },
			'other': 'primitive'
		})

		cache = CMemoryCache.getInstance()
		expect(await cache.get('hydrated')).toBe('val')
		expect((CMemoryCache as any)._storage.has('cache:invalid')).toBe(false)
		expect((CMemoryCache as any)._storage.has('other')).toBe(false)

		// Error during hydration warns and still initializes usable empty storage
		;(CMemoryCache as any).instance = null
		;(CMemoryCache as any)._storage = null
		vi.spyOn(hydration, 'getSSRPayload').mockImplementationOnce(() => {
			throw new Error('hydration boom')
		})
		const recovered = CMemoryCache.getInstance()
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(await recovered.getKeyList()).toEqual([])
	})

	it('handles getKeyList on client and server', async () => {
		cache = CMemoryCache.getInstance()
		await cache.set('k1', 1, 5000)
		await cache.set('k2', 2, 5000)
		;(CMemoryCache as any)._storage.set('other:k3', { data: 3, timestamp: Date.now(), lifetime: 5000 })

		expect(await cache.getKeyList()).toEqual(['k1', 'k2'])

		// Server with no payload
		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce(null as any)
		expect(await cache.getKeyList({ event: {} })).toEqual([])

		// Server with payload
		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:s1': { data: 1, timestamp: Date.now(), lifetime: 5000 },
			'other:s2': {}
		})
		expect(await cache.getKeyList({ ssrContext: {} })).toEqual(['s1'])
	})

	it('handles get on server and client including expiration, SSR fallback, and errors', async () => {
		cache = CMemoryCache.getInstance()
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Server: valid, expired, missing, error
		const now = Date.now()
		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:valid': { data: 'ok', timestamp: now, lifetime: 5000 },
			'cache:expired': { data: 'old', timestamp: now - 10000, lifetime: 5000 }
		})
		expect(await cache.get('valid', { node: {} })).toBe('ok')

		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:expired': { data: 'old', timestamp: now - 10000, lifetime: 5000 }
		})
		expect(await cache.get('expired', { node: {} })).toBeNull()

		vi.spyOn(hydration, 'getSSRPayload').mockImplementationOnce(() => {
			throw new Error('ssr read fail')
		})
		expect(await cache.get('err', { event: {} })).toBeNull()
		expect(warnSpy).toHaveBeenCalled()

		// Client: expired in storage -> deleted, then hydrated from SSR fallback and cached locally
		;(CMemoryCache as any)._storage.set('cache:exp', { data: 'old', timestamp: now - 10000, lifetime: 1000 })
		const ssrSpy = vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:exp': { data: 'fresh', timestamp: now, lifetime: 5000 }
		})
		expect(await cache.get('exp')).toBe('fresh')
		ssrSpy.mockClear()
		expect(await cache.get('exp')).toBe('fresh') // served directly from local storage without hitting SSR payload again
		expect(ssrSpy).not.toHaveBeenCalled()

		// Client: SSR fallback error warns and returns null
		warnSpy.mockClear()
		vi.spyOn(hydration, 'getSSRPayload').mockImplementationOnce(() => {
			throw new Error('client ssr fail')
		})
		expect(await cache.get('missing')).toBeNull()
		expect(warnSpy).toHaveBeenCalledTimes(1)
	})

	it('handles set, remove, and removeByPrefix on server and client', async () => {
		cache = CMemoryCache.getInstance()
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Server set
		const ctx1: any = { event: {}, payload: { data: {} } }
		await cache.set('a', 1, 5000, ctx1)
		expect(ctx1.payload.data['cache:a'].data).toBe(1)

		const ctx2: any = { ssrContext: { payload: { data: {} } } }
		await cache.set('b', 2, 5000, ctx2)
		expect(ctx2.ssrContext.payload.data['cache:b'].data).toBe(2)

		// Server set error
		const badCtx: any = {
			event: {},
			get payload() {
				throw new Error('payload boom')
			}
		}
		await cache.set('c', 3, 5000, badCtx)
		expect(warnSpy).toHaveBeenCalledTimes(1)

		// Server remove
		await cache.remove('a', ctx1)
		expect(ctx1.payload.data['cache:a']).toBeUndefined()
		await cache.remove('c', badCtx)
		expect(warnSpy).toHaveBeenCalledTimes(2)

		// Server removeByPrefix removes all matching keys and preserves others
		await cache.set('p_1', 1, 5000, ctx1)
		await cache.set('p_2', 2, 5000, ctx1)
		await cache.set('other', 3, 5000, ctx1)
		await cache.removeByPrefix('p_', ctx1)
		expect(ctx1.payload.data['cache:p_1']).toBeUndefined()
		expect(ctx1.payload.data['cache:p_2']).toBeUndefined()
		expect(ctx1.payload.data['cache:other'].data).toBe(3)
		await cache.removeByPrefix('p_', badCtx)
		expect(warnSpy).toHaveBeenCalledTimes(3)

		// Client remove & removeByPrefix
		await cache.set('x_1', 1, 5000)
		await cache.set('x_2', 2, 5000)
		await cache.set('y_1', 3, 5000)
		await cache.remove('x_1')
		expect(await cache.get('x_1')).toBeNull()
		await cache.removeByPrefix('x_')
		expect(await cache.get('x_2')).toBeNull()
		expect(await cache.get('y_1')).toBe(3)
	})

	it('handles getRemainingTime and cleanupExpired', async () => {
		cache = CMemoryCache.getInstance()
		const now = Date.now()

		// Client getRemainingTime
		expect(await cache.getRemainingTime('missing')).toBeNull()
		await cache.set('rem', 'v', 5000)
		const clientRem = await cache.getRemainingTime('rem')
		expect(clientRem).toBeGreaterThan(0)
		expect(clientRem).toBeLessThanOrEqual(5000)

		// Server getRemainingTime
		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({
			'cache:srem': { data: 'v', timestamp: now, lifetime: 5000 }
		})
		const serverRem = await cache.getRemainingTime('srem', { event: {} })
		expect(serverRem).toBeGreaterThan(0)
		expect(serverRem).toBeLessThanOrEqual(5000)

		vi.spyOn(hydration, 'getSSRPayload').mockReturnValueOnce({})
		expect(await cache.getRemainingTime('missing', { event: {} })).toBeNull()

		// cleanupExpired
		;(CMemoryCache as any)._storage.set('cache:old', { data: 1, timestamp: now - 10000, lifetime: 1000 })
		;(CMemoryCache as any)._storage.set('cache:fresh', { data: 2, timestamp: now, lifetime: 10000 })
		;(CMemoryCache as any)._storage.set('noncache:old', { data: 3, timestamp: now - 10000, lifetime: 1000 })
		await cache.cleanupExpired()
		expect((CMemoryCache as any)._storage.has('cache:old')).toBe(false)
		expect((CMemoryCache as any)._storage.has('cache:fresh')).toBe(true)
		expect((CMemoryCache as any)._storage.has('noncache:old')).toBe(true)
	})
})

