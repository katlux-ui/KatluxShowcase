import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from './RequestProvider'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'

class StubCache extends ACacheProvider {
	private store = new Map<string, { data: any; timestamp: number; lifetime: number }>()

	async get<T>(key: string): Promise<T | null> {
		const entry = this.store.get(key)
		if (!entry) return null
		if (Date.now() - entry.timestamp > entry.lifetime) {
			this.store.delete(key)
			return null
		}
		return entry.data as T
	}

	async set<T>(key: string, data: T, lifetime: number): Promise<void> {
		this.store.set(key, { data, timestamp: Date.now(), lifetime })
	}

	async remove(key: string): Promise<void> { this.store.delete(key) }
	async removeByPrefix(prefix: string): Promise<void> {
		for (const k of [...this.store.keys()]) {
			if (k.startsWith(prefix)) this.store.delete(k)
		}
	}
	async getRemainingTime(key: string): Promise<number | null> { return 1000 }
	async getKeyList(): Promise<string[]> { return [...this.store.keys()] }
	async cleanupExpired(): Promise<void> {}
	snapshot() { return this.store }
}

describe('RequestProvider with Payload Encryption & SSR Security', () => {
	const secretKey = 'encryption-test-key-32-bytes!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	beforeEach(() => {
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
	})

	it('encrypts outbound mutation payloads (POST) on the client before calling $fetch', async () => {
		let capturedFetchOptions: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			capturedFetchOptions = opts
			return Promise.resolve({ success: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new RequestProvider()
		provider.setEncryption({
			enabled: true,
			key: secretKey
		})

		const sensitiveCustomer = { id: 101, name: 'Alice Smith', secretPin: '9876' }
		await provider.request('/api/customers', {
			method: 'POST',
			body: sensitiveCustomer
		})

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedFetchOptions.method).toBe('POST')
		// The payload sent across the network must be an encrypted envelope
		expect(capturedFetchOptions.body.__encrypted).toBe(true)
		expect(capturedFetchOptions.body.alg).toBe('AES-GCM')
		expect(typeof capturedFetchOptions.body.ciphertext).toBe('string')

		// Decrypt the captured body to verify integrity
		const decryptedBody = await cryptoProvider.decrypt(capturedFetchOptions.body)
		expect(decryptedBody).toEqual(sensitiveCustomer)
	})

	it('transparently decrypts incoming encrypted response payloads on the client', async () => {
		const rawCustomerList = [
			{ id: 1, name: 'Customer One', balance: 5000 },
			{ id: 2, name: 'Customer Two', balance: 12000 }
		]
		// Server returns an encrypted envelope
		const encryptedEnvelope = await cryptoProvider.encrypt(rawCustomerList)

		const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const provider = new RequestProvider()
		provider.setEncryption({
			enabled: true,
			key: secretKey
		})

		const result = await provider.request<typeof rawCustomerList>('/api/customers')
		expect(mockFetch).toHaveBeenCalledTimes(1)
		// Consumer receives transparently decrypted records
		expect(result).toEqual(rawCustomerList)
	})

	describe('SSR Security Guard (decryptOnSSR)', () => {
		it('prevents decryption on server when decryptOnSSR is false (preserving ciphertext in server memory)', async () => {
			const protectedData = { secretAccount: 'CONFIDENTIAL-007', amount: 999999 }
			const encryptedEnvelope = await cryptoProvider.encrypt(protectedData)

			const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const cache = new StubCache()
			const provider = new RequestProvider(cache, 60_000)
			provider.setEncryption({
				enabled: true,
				key: secretKey,
				decryptOnSSR: false // Disallow server-side plaintext exposure
			})

			// Simulate server SSR context via context.event.node
			const serverContext = {
				event: {
					node: {
						req: { headers: { host: 'localhost:3000' } }
					}
				}
			}

			const result = await provider.request<any>('/api/protected-data', {
				context: serverContext
			})

			// Crucial security assertion: server result MUST remain ciphertext envelope
			expect(result.__encrypted).toBe(true)
			expect(result.ciphertext).toBeDefined()
			expect(result.ciphertext).toBe(encryptedEnvelope.ciphertext)

			// Cached data on server must ALSO remain encrypted envelope
			const cachedRaw = await cache.get<any>(cache.getKeyList()[0] || '')
			if (cachedRaw) {
				expect(cachedRaw.__encrypted).toBe(true)
			}
		})

		it('permits decryption on server when decryptOnSSR is true (default behavior)', async () => {
			const protectedData = { publicRecord: 'General Info' }
			const encryptedEnvelope = await cryptoProvider.encrypt(protectedData)

			const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				key: secretKey,
				decryptOnSSR: true
			})

			const serverContext = {
				event: {
					node: {
						req: { headers: { host: 'localhost:3000' } }
					}
				}
			}

			const result = await provider.request<any>('/api/public-record', {
				context: serverContext
			})

			expect(result).toEqual(protectedData)
		})
	})

	it('serves cached decrypted data cleanly on subsequent client-side reads', async () => {
		const dataset = [{ id: 10, title: 'Item 10' }]
		const encryptedEnvelope = await cryptoProvider.encrypt(dataset)

		const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const cache = new StubCache()
		const provider = new RequestProvider(cache, 60_000)
		provider.setEncryption({
			enabled: true,
			key: secretKey
		})

		// 1. Initial request from network
		const firstResult = await provider.request('/api/items')
		expect(firstResult).toEqual(dataset)
		expect(mockFetch).toHaveBeenCalledTimes(1)

		// 2. Second request served from cache
		const secondResult = await provider.request('/api/items')
		expect(secondResult).toEqual(dataset)
		expect(mockFetch).toHaveBeenCalledTimes(1)
	})

	it('supports per-request encryption override options', async () => {
		let capturedFetchOptions: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			capturedFetchOptions = opts
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new RequestProvider()
		// Instance has encryption disabled
		provider.setEncryption({ enabled: false })

		const perRequestKey = 'per-request-override-key-12345!'
		const body = { secureField: 'test' }

		// Pass encryption enabled on specific request
		await provider.request('/api/override', {
			method: 'POST',
			body,
			encryption: {
				enabled: true,
				key: perRequestKey
			}
		})

		expect(capturedFetchOptions.body.__encrypted).toBe(true)
		const overrideCrypto = new CWebCryptoEncryptionProvider(perRequestKey)
		const decrypted = await overrideCrypto.decrypt(capturedFetchOptions.body)
		expect(decrypted).toEqual(body)
	})
})
