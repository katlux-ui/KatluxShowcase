import { describe, it, expect, beforeEach } from 'vitest'
import { CacheProviderFactory } from './CacheProviderFactory'
import { ECacheStrategy } from '../types'
import { ACacheProvider } from './ACacheProvider'

class DummyCache extends ACacheProvider {
	private static instance: DummyCache
	static getInstance() {
		if (!this.instance) this.instance = new DummyCache()
		return this.instance
	}
	async getKeyList() { return [] }
	async get<T>() { return null }
	async set() {}
	async remove() {}
	async removeByPrefix() {}
	async getRemainingTime() { return null }
	async cleanupExpired() {}
}

describe('CacheProviderFactory', () => {
	beforeEach(() => {
		CacheProviderFactory.clearInstances()
	})

	it('dynamically loads Memory cache provider', async () => {
		const provider = await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
		expect(provider).not.toBeNull()
		expect(provider).toBeInstanceOf(ACacheProvider)
	})

	it('returns the same singleton instance on subsequent calls', async () => {
		const p1 = await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
		const p2 = await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
		expect(p1).toBe(p2)
	})

	it('returns undefined from getProviderSync before loading, and returns instance after loading', async () => {
		expect(CacheProviderFactory.getProviderSync(ECacheStrategy.Session)).toBeUndefined()
		const loaded = await CacheProviderFactory.getProvider(ECacheStrategy.Session)
		expect(CacheProviderFactory.getProviderSync(ECacheStrategy.Session)).toBe(loaded)
	})

	it('returns null for unknown strategy', async () => {
		const unknown = await CacheProviderFactory.getProvider('NonExistent' as any)
		expect(unknown).toBeNull()
	})

	it('supports registering a custom driver with an async loader', async () => {
		CacheProviderFactory.registerDriver('custom-async', async () => ({
			getInstance: () => DummyCache.getInstance(),
		}))

		const provider = await CacheProviderFactory.getProvider('custom-async')
		expect(provider).toBeInstanceOf(DummyCache)
		expect(CacheProviderFactory.getProviderSync('custom-async')).toBe(provider)
	})

	it('supports registering a custom driver with a direct class object', async () => {
		CacheProviderFactory.registerDriver('custom-direct', DummyCache)

		const provider = await CacheProviderFactory.getProvider('custom-direct')
		expect(provider).toBeInstanceOf(DummyCache)
	})

	it('clearInstances clears singleton cache', async () => {
		await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
		expect(CacheProviderFactory.getProviderSync(ECacheStrategy.Memory)).toBeDefined()
		CacheProviderFactory.clearInstances()
		expect(CacheProviderFactory.getProviderSync(ECacheStrategy.Memory)).toBeUndefined()
	})
})
