import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'
import { ECacheStrategy } from '../../services/types'

describe('RequestProvider branch coverage', () => {
	beforeEach(async () => {
		RequestProvider.resetEphemeralKeyDiscriminators()
		RequestProvider.setContextResolver(undefined)
		await CMemoryCache.getInstance().removeByPrefix('')
	})

	afterEach(() => {
		RequestProvider.resetEphemeralKeyDiscriminators()
		RequestProvider.setContextResolver(undefined)
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('configures cacheProvider, cacheLifetime, deduplicate, queue, and contextResolver', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const rp = new RequestProvider(ECacheStrategy.Memory, 5000, false)
		expect(rp.cacheStrategy).toBe(ECacheStrategy.Memory)
		await vi.waitFor(() => {
			expect(rp.cacheProvider).toBe(CMemoryCache.getInstance())
		})
		expect(rp.cacheLifetime).toBe(5000)
		expect(rp.deduplicate).toBe(false)
		expect(rp.queue).toBe(false)

		// Once cached in CacheProviderFactory, a subsequent provider resolves synchronously
		const rpSync = new RequestProvider(ECacheStrategy.Memory)
		expect(rpSync.cacheProvider).toBe(CMemoryCache.getInstance())

		rp.setQueue(true)
		expect(rp.queue).toBe(true)

		// Missing provider warns and preserves existing cacheProvider
		rp.setCacheProvider(undefined)
		expect(warnSpy).toHaveBeenCalledWith('RequestProvider: provider is required')
		expect(rp.cacheProvider).toBe(CMemoryCache.getInstance())

		// Passing concrete ACacheProvider instance clears cacheStrategy
		const directCache = CMemoryCache.getInstance()
		rp.setCacheProvider(directCache)
		expect(rp.cacheProvider).toBe(directCache)
		expect(rp.cacheStrategy).toBeUndefined()

		// Static contextResolver getter/setter
		const resolver = () => ({ custom: true })
		RequestProvider.setContextResolver(resolver)
		expect(RequestProvider.getContextResolver()).toBe(resolver)
	})

	it('registers and resolves encryption cipher providers by kid and unregisters on clearEncryption/dispose', async () => {
		const rp = new RequestProvider()
		rp.setEncryption({ enabled: true, key: 'secret-key-12345678901234567890', kid: 'rp-k1' } as any)

		const resolvedByKid = RequestProvider.resolveCipherProvider('rp-k1')
		expect(resolvedByKid).toBeDefined()
		const encrypted = await resolvedByKid!.encrypt('hello')
		expect(await resolvedByKid!.decrypt(encrypted)).toBe('hello')

		// Unmatched or forbidden kids return undefined
		expect(RequestProvider.resolveCipherProvider('unknown-kid')).toBeUndefined()
		expect(RequestProvider.resolveCipherProvider('__proto__')).toBeUndefined()
		// Default resolution succeeds when exactly one encrypted provider is active
		expect(RequestProvider.resolveCipherProvider()).toBe(resolvedByKid)

		// clearEncryption unregisters the provider
		rp.clearEncryption()
		expect(rp.encryption).toBeUndefined()
		expect(RequestProvider.resolveCipherProvider('rp-k1')).toBeUndefined()
	})

	it('delivers responses to onDataReceived, supports refresh, and cleans up state on dispose', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const fetchMock = vi.fn()
			.mockResolvedValueOnce({ items: [1] })
			.mockResolvedValueOnce({ items: [1, 2] })
		vi.stubGlobal('$fetch', fetchMock)

		const rp = new RequestProvider(ECacheStrategy.Memory, 5000)
		const cb = vi.fn()
		rp.onDataReceived(cb)

		// refresh before any request warns and returns null
		expect(rp.hasLastUrl()).toBe(false)
		expect(await rp.refresh()).toBeNull()
		expect(warnSpy).toHaveBeenCalledWith('[RequestProvider] refresh called before any request was made.')

		const first = await rp.request('/api/items', { method: 'GET' })
		expect(first).toEqual({ items: [1] })
		expect(rp.hasLastUrl()).toBe(true)
		expect(cb).toHaveBeenCalledTimes(1)
		expect(cb).toHaveBeenLastCalledWith({ items: [1] }, undefined, '/api/items')

		// Hard refresh bypasses cache and delivers updated payload to callback
		const refreshed = await rp.refresh(true)
		expect(refreshed).toEqual({ items: [1, 2] })
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(cb).toHaveBeenCalledTimes(2)
		expect(cb).toHaveBeenLastCalledWith({ items: [1, 2] }, undefined, '/api/items')

		// dispose clears lastUrl and callback
		rp.dispose()
		expect(rp.hasLastUrl()).toBe(false)
		expect(await rp.refresh()).toBeNull()
	})
})

