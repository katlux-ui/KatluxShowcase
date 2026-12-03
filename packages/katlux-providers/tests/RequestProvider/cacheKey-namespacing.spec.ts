import { describe, it, expect } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'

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

	describe('Encrypted cache key security (BUG-028 - Option A)', () => {
		it('does not contain fastKeyHash output or passphrase when using raw string passphrase', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const { fastKeyHash } = await import('#providers/EncryptionProvider/cryptoUtils')
			const passphrase = 'super-secret-user-passphrase-2026!'
			const fastHash = fastKeyHash(passphrase)

			const provider = new RequestProvider()
			const cacheKey = getKey(provider, '/api/secure-data', {
				method: 'GET',
				encryption: {
					enabled: true,
					key: passphrase
				}
			})

			// Must NEVER contain fastKeyHash (low-work-factor verification oracle)
			expect(cacheKey).not.toContain(fastHash)
			expect(cacheKey).not.toContain(`enc_${fastHash}`)
			// Must NEVER contain raw plaintext passphrase
			expect(cacheKey).not.toContain(passphrase)
			// Uses ephemeral in-memory random discriminator (0 bits of passphrase leaked)
			expect(cacheKey).toMatch(/\|enc_ephem_[0-9a-f]+/)
		})

		it('reuses the same ephemeral discriminator within the same session for the same passphrase', () => {
			;(globalThis as any).allowExpectedWarnings()
			const provider = new RequestProvider()
			const key1 = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'passphrase-alpha' }
			})
			const key2 = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'passphrase-alpha' }
			})

			expect(key1).toBe(key2)
		})

		it('produces distinct, collision-free cache keys for different passphrases in the same session', () => {
			;(globalThis as any).allowExpectedWarnings()
			const provider = new RequestProvider()
			const key1 = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'passphrase-alpha' }
			})
			const key2 = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'passphrase-beta' }
			})

			expect(key1).not.toBe(key2)
			expect(key1).toContain('|enc_ephem_')
			expect(key2).toContain('|enc_ephem_')
		})

		it('generates a fresh random discriminator across sessions after reset', () => {
			;(globalThis as any).allowExpectedWarnings()
			const provider = new RequestProvider()
			const keyBefore = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'test-passphrase' }
			})

			// Simulate page reload / new session
			RequestProvider.resetEphemeralKeyDiscriminators()

			const keyAfter = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'test-passphrase' }
			})

			expect(keyBefore).not.toBe(keyAfter)
		})

		it('uses explicit kid / keyId / activeKid when available without generating ephemeral token', () => {
			const provider = new RequestProvider()
			const keyWithKid = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'some-passphrase', kid: 'key-v2' }
			})
			const keyWithKeyId = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'some-passphrase', keyId: 'key-v3' }
			})
			const keyWithActiveKid = getKey(provider, '/api/data', {
				encryption: { enabled: true, key: 'some-passphrase', activeKid: 'key-v4' } as any
			})

			expect(keyWithKid).toContain('|enc_key-v2')
			expect(keyWithKeyId).toContain('|enc_key-v3')
			expect(keyWithActiveKid).toContain('|enc_key-v4')
			expect(keyWithKid).not.toContain('ephem_')
		})
	})
})


