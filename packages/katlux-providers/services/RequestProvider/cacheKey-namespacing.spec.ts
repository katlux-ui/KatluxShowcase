import { describe, it, expect } from 'vitest'
import { RequestProvider } from './RequestProvider'

const getKey = (provider: RequestProvider, url: string, options?: any): string => {
	return (provider as any).getUniqueKey(url, options)
}

describe('RequestProvider cacheKey Namespacing', () => {
	it('generates standard unprefixed key when no cacheKey is configured', () => {
		const provider = new RequestProvider()
		const key = getKey(provider, '/api/users')
		expect(key).not.toContain(':')
		expect(key).toContain('/api/users')
	})

	it('prefixes key with instance cacheKey when provider.cacheKey is set', () => {
		const provider = new RequestProvider()
		provider.cacheKey = 'tenant-1'
		const key = getKey(provider, '/api/users')
		expect(key.startsWith('tenant-1:')).toBe(true)
	})

	it('options.cacheKey takes precedence over provider.cacheKey', () => {
		const provider = new RequestProvider()
		provider.cacheKey = 'default-tenant'
		const key = getKey(provider, '/api/users', { cacheKey: 'override-tenant' })
		expect(key.startsWith('override-tenant:')).toBe(true)
	})

	it('prevents cache collisions between different contexts for the same endpoint and params', () => {
		const provider1 = new RequestProvider()
		provider1.cacheKey = 'catalog-modal'

		const provider2 = new RequestProvider()
		provider2.cacheKey = 'main-table'

		const key1 = getKey(provider1, '/api/products', { query: { category: 'electronics' } })
		const key2 = getKey(provider2, '/api/products', { query: { category: 'electronics' } })

		expect(key1).not.toBe(key2)
		expect(key1).toBe(`catalog-modal:${key2.replace('main-table:', '')}`)
	})

	it('incorporates cacheKey when custom options.key is provided', () => {
		const provider = new RequestProvider()
		provider.cacheKey = 'dashboard'
		const key = getKey(provider, '/api/stats', { key: 'custom-stats-key' })
		expect(key).toBe('dashboard:custom-stats-key')

		// Without cacheKey, returns custom key as-is
		const providerNoKey = new RequestProvider()
		expect(getKey(providerNoKey, '/api/stats', { key: 'custom-stats-key' })).toBe('custom-stats-key')
	})
})
