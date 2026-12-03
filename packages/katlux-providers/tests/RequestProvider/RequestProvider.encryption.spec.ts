import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { ACacheProvider } from '#providers/CacheProvider/ACacheProvider'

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
			key: secretKey,
			kid: 'test-kid'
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
		const decryptedBody = await cryptoProvider.decrypt(capturedFetchOptions.body, {
			url: '/api/customers',
			method: 'POST'
		})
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
			key: secretKey,
			kid: 'test-kid'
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
				kid: 'test-kid',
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
			const keys = await cache.getKeyList()
			expect(keys.length).toBeGreaterThan(0)
			const cachedRaw = await cache.get<any>(keys[0])
			expect(cachedRaw).not.toBeNull()
			expect(cachedRaw.__encrypted).toBe(true)
			expect(JSON.stringify(cachedRaw)).not.toContain('CONFIDENTIAL-007')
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
				kid: 'test-kid',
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
			key: secretKey,
			kid: 'test-kid'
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
				key: perRequestKey,
				kid: 'per-req-kid'
			}
		})

		expect(capturedFetchOptions.body.__encrypted).toBe(true)
		const overrideCrypto = new CWebCryptoEncryptionProvider(perRequestKey)
		const decrypted = await overrideCrypto.decrypt(capturedFetchOptions.body, {
			url: '/api/override',
			method: 'POST'
		})
		expect(decrypted).toEqual(body)
	})

	it('encrypts outbound PUT and PATCH mutation bodies before dispatch', async () => {
		const capturedBodies: any[] = []
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			capturedBodies.push(opts.body)
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new RequestProvider()
		provider.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid'
		})

		// 1. PUT request
		const putPayload = { id: 10, status: 'approved' }
		await provider.request('/api/items/10', { method: 'PUT', body: putPayload })
		expect(capturedBodies[0].__encrypted).toBe(true)
		expect(await cryptoProvider.decrypt(capturedBodies[0], {
			url: '/api/items/10',
			method: 'PUT'
		})).toEqual(putPayload)

		// 2. PATCH request
		const patchPayload = { status: 'archived' }
		await provider.request('/api/items/10', { method: 'PATCH', body: patchPayload })
		expect(capturedBodies[1].__encrypted).toBe(true)
		expect(await cryptoProvider.decrypt(capturedBodies[1], {
			url: '/api/items/10',
			method: 'PATCH'
		})).toEqual(patchPayload)
	})

	it('safely passes through unencrypted error responses without throwing decryption errors', async () => {
		const unencryptedError = { statusCode: 403, statusMessage: 'Forbidden', error: 'Access Denied' }
		const mockFetch = vi.fn().mockResolvedValue(unencryptedError)
		;(globalThis as any).$fetch = mockFetch

		const provider = new RequestProvider()
		provider.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid'
		})

		// When API returns unencrypted response, RequestProvider must return it intact
		const result = await provider.request('/api/restricted')
		expect(result).toEqual(unencryptedError)
	})

	it('encrypts plaintext API responses before storing in cache (pre-cache encryption)', async () => {
		const plaintextData = { id: 42, secretCode: 'SECRET-999' }
		const mockFetch = vi.fn().mockResolvedValue(plaintextData)
		;(globalThis as any).$fetch = mockFetch

		const cache = new StubCache()
		const provider = new RequestProvider(cache, 60_000)
		provider.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid'
		})

		// 1. Initial request from network returns plaintext
		const firstResult = await provider.request('/api/secure-data')
		expect(firstResult).toEqual(plaintextData)

		// 2. Verify cached representation in storage is ENCRYPTED
		const cacheKeys = await cache.getKeyList()
		expect(cacheKeys.length).toBe(1)
		const rawCached = await cache.get<any>(cacheKeys[0])
		expect(rawCached.__encrypted).toBe(true)
		expect(rawCached.ciphertext).toBeDefined()

		// 3. Subsequent request served from cache should be transparently decrypted
		const secondResult = await provider.request('/api/secure-data')
		expect(secondResult).toEqual(plaintextData)
		expect(mockFetch).toHaveBeenCalledTimes(1)
	})

	describe('Pass 5: Algorithm Dispatch, Cipher Caching & Lifecycle', () => {
		it('Pass 5 #6: correctly dispatches to AES-CBC provider when algorithm is AES-CBC', async () => {
			let capturedBody: any
			const mockFetch = vi.fn().mockImplementation((url, opts) => {
				capturedBody = opts.body
				return Promise.resolve(capturedBody)
			})
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				algorithm: 'AES-CBC',
				key: secretKey,
				kid: 'test-kid'
			})

			const data = { cbcPayload: 'cbc-data' }
			const res = await provider.request('/api/cbc-test', { method: 'POST', body: data })

			expect(capturedBody.__encrypted).toBe(true)
			expect(capturedBody.alg).toBe('AES-CBC-256+HMAC-SHA-256')
			expect(capturedBody.tag).toBeDefined()
			expect(res).toEqual(data)
		})

		it('Pass 5 #6: correctly dispatches to RSA-OAEP provider when algorithm is RSA-OAEP', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			let capturedBody: any
			const mockFetch = vi.fn().mockImplementation((url, opts) => {
				capturedBody = opts.body
				return Promise.resolve(capturedBody)
			})
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				algorithm: 'RSA-OAEP',
				publicKey: rsaPair.publicKey,
				privateKey: rsaPair.privateKey
			})

			const data = { rsaPayload: 'rsa-confidential' }
			const res = await provider.request('/api/rsa-test', { method: 'POST', body: data })

			expect(capturedBody.__encrypted).toBe(true)
			expect(capturedBody.alg).toContain('RSA-OAEP')
			expect(capturedBody.wrappedKey).toBeDefined()
			expect(res).toEqual(data)
		})

		it('Pass 5 #6: correctly dispatches to ECDH provider when algorithm is ECDH', async () => {
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			let capturedBody: any
			const mockFetch = vi.fn().mockImplementation((url, opts) => {
				capturedBody = opts.body
				return Promise.resolve(capturedBody)
			})
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				algorithm: 'ECDH',
				recipientPublicKey: ecdhPair.publicKey,
				recipientPrivateKey: ecdhPair.privateKey
			})

			const data = { ecdhPayload: 'ecdh-forward-secure' }
			const res = await provider.request('/api/ecdh-test', { method: 'POST', body: data })

			expect(capturedBody.__encrypted).toBe(true)
			expect(capturedBody.alg).toContain('ECDH')
			expect(capturedBody.epk).toBeDefined()
			expect(res).toEqual(data)
		})

		it('Pass 5 #7 & #12: reuses cipher provider across requests and cleans up on clearEncryption()', async () => {
			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid'
			})

			const cipher1 = (provider as any).getCipherProvider((provider as any).encryption)
			const cipher2 = (provider as any).getCipherProvider((provider as any).encryption)
			// Cipher instance is cached and reused
			expect(cipher1).toBe(cipher2)

			// clearEncryption wipes keys and clears cached instance
			provider.clearEncryption()
			expect(provider.encryption).toBeUndefined()
			expect((provider as any)._cachedCipherProvider).toBeUndefined()
		})

		it('bypasses outbound encryption for FormData, URLSearchParams, and ArrayBuffer mutation bodies', async () => {
			let capturedBody: any
			const mockFetch = vi.fn().mockImplementation((url, opts) => {
				capturedBody = opts.body
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			provider.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid'
			})

			// 1. URLSearchParams
			const params = new URLSearchParams({ test: 'value' })
			await provider.request('/api/upload', { method: 'POST', body: params })
			expect(capturedBody).toBe(params)
			expect(capturedBody.__encrypted).toBeUndefined()

			// 2. ArrayBuffer
			const buffer = new Uint8Array([1, 2, 3, 4]).buffer
			await provider.request('/api/binary', { method: 'PUT', body: buffer })
			expect(capturedBody).toBe(buffer)
			expect(capturedBody.__encrypted).toBeUndefined()

			// 3. Uint8Array (ArrayBuffer.isView)
			const view = new Uint8Array([5, 6, 7, 8])
			await provider.request('/api/view', { method: 'POST', body: view })
			expect(capturedBody).toBe(view)
			expect(capturedBody.__encrypted).toBeUndefined()
		})

		it('handles circular references in isDataEncrypted safely without infinite recursion', () => {
			const provider = new RequestProvider()
			provider.setEncryption({ enabled: true, key: secretKey, kid: 'test-kid' })
			const cipher = (provider as any).getCipherProvider((provider as any).encryption)

			const circular: any = { name: 'circular-test' }
			circular.self = circular

			expect(() => (provider as any).isDataEncrypted(cipher, circular)).not.toThrow()
			expect((provider as any).isDataEncrypted(cipher, circular)).toBe(false)
		})
	})
})

