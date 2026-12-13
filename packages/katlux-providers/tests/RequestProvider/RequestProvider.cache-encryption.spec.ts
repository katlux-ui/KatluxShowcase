import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'
import { CLocalStorageCache } from '#providers/CacheProvider/CLocalStorageCache'
import { CBrowserSessionCache } from '#providers/CacheProvider/CBrowserSessionCache'
import { CCookieCache } from '#providers/CacheProvider/CCookieCache'
import { CApplicationCache } from '#providers/CacheProvider/CApplicationCache'
import { CServerSessionCache } from '#providers/CacheProvider/CServerSessionCache'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import type { IRequestOptions } from '#providers/types'
import type { ACacheProvider } from '#providers/CacheProvider/ACacheProvider'

class MockStorage implements Storage {
	private store = new Map<string, string>()
	get length() { return this.store.size }
	clear() { this.store.clear() }
	getItem(key: string) { return this.store.get(key) ?? null }
	key(index: number) { return [...this.store.keys()][index] ?? null }
	removeItem(key: string) { this.store.delete(key) }
	setItem(key: string, value: string) { this.store.set(key, String(value)) }
	getRawStore() { return this.store }
}

describe('C3: Cache × Field Encryption at Rest (TASK-025-3)', () => {
	const secretKey = 'cache-at-rest-secret-key-32-bytes!'
	let mockLocalStorage: MockStorage
	let mockSessionStorage: MockStorage
	let cookieWrites: string[]

	beforeEach(() => {
		mockLocalStorage = new MockStorage()
		mockSessionStorage = new MockStorage()
		cookieWrites = []

		vi.stubGlobal('window', {
			localStorage: mockLocalStorage,
			sessionStorage: mockSessionStorage
		})
		vi.stubGlobal('localStorage', mockLocalStorage)
		vi.stubGlobal('sessionStorage', mockSessionStorage)
		const cookieStore = new Map<string, string>()
		vi.stubGlobal('document', {
			get cookie() {
				return [...cookieStore.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
			},
			set cookie(val: string) {
				cookieWrites.push(val)
				const [pair] = val.split(';')
				const [k, v] = pair.split('=')
				if (k) cookieStore.set(k.trim(), v ? v.trim() : '')
			}
		})

		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		;(CMemoryCache as any).storage?.clear()
		;(CApplicationCache as any).storage?.clear()
		CServerSessionCache.storage.clear()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
		;(CMemoryCache as any).storage?.clear()
		;(CApplicationCache as any).storage?.clear()
		CServerSessionCache.storage.clear()
	})

	const serverTestContext: IRequestOptions = {
		context: {
			event: {
				node: {
					req: { headers: {} }
				},
				context: { sessionId: 'server-session-qa-123' }
			}
		}
	}

	const adapters: {
		name: string
		create: () => ACacheProvider
		requestOptions?: IRequestOptions
		getRawStorage: (cache: ACacheProvider) => Promise<string>
	}[] = [
		{
			name: 'CMemoryCache',
			create: () => CMemoryCache.getInstance(),
			getRawStorage: async () => JSON.stringify([...(CMemoryCache as any).storage.values()])
		},
		{
			name: 'CLocalStorageCache',
			create: () => CLocalStorageCache.getInstance(),
			getRawStorage: async () => JSON.stringify([...mockLocalStorage.getRawStore().values()])
		},
		{
			name: 'CBrowserSessionCache',
			create: () => CBrowserSessionCache.getInstance(),
			getRawStorage: async () => JSON.stringify([...mockSessionStorage.getRawStore().values()])
		},
		{
			name: 'CCookieCache',
			create: () => new CCookieCache(),
			getRawStorage: async () => cookieWrites.join(';;;') + ';;;' + ((globalThis as any).document?.cookie || '')
		},
		{
			name: 'CApplicationCache',
			create: () => CApplicationCache.getInstance(),
			requestOptions: serverTestContext,
			getRawStorage: async () => JSON.stringify([...(CApplicationCache as any).storage.values()])
		},
		{
			name: 'CServerSessionCache',
			create: () => CServerSessionCache.getInstance(),
			requestOptions: serverTestContext,
			getRawStorage: async () => JSON.stringify([...CServerSessionCache.storage.values()].map(m => [...m.values()]))
		}
	]

	for (const adapter of adapters) {
		it(`stores full envelope at rest and protects unlisted fields across ${adapter.name}`, async () => {
			const cache = adapter.create()
			mockLocalStorage.clear()
			mockSessionStorage.clear()
			cookieWrites = []
			;(CMemoryCache as any).storage?.clear()
			;(CApplicationCache as any).storage?.clear()
			CServerSessionCache.storage.clear()

			const sensitiveProfile = {
				id: 'usr-900',
				name: 'Alice Smith',
				ssn: '123-45-6789',
				meta: { createdBy: 'admin-bob' }
			}

			const mockFetch = vi.fn().mockResolvedValue(sensitiveProfile)
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				fields: ['ssn'], // Only SSN is explicitly targeted for field encryption
				decryptOnSSR: true // Ensure server-side reads unwrap cache envelopes
			})

			// 1. Initial request populates cache
			const result = await rp.request<typeof sensitiveProfile>('/api/profile', adapter.requestOptions)
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(result).toEqual(sensitiveProfile)

			// 2. Inspect raw storage at rest
			const rawStorage = await adapter.getRawStorage(cache)

			// Raw storage must contain the encrypted envelope marker
			expect(rawStorage).toContain('__encrypted')
			expect(rawStorage).toContain('ciphertext')

			// CRITICAL "Major 1" Guarantee: Neither targeted nor unlisted fields appear in plaintext
			expect(rawStorage).not.toContain('Alice Smith')
			expect(rawStorage).not.toContain('123-45-6789')
			expect(rawStorage).not.toContain('admin-bob')

			// 3. Second request must hit cache and return fully decrypted data
			mockFetch.mockRejectedValue(new Error('Network offline — must read from cache'))
			const cachedResult = await rp.request<typeof sensitiveProfile>('/api/profile', adapter.requestOptions)
			expect(cachedResult).toEqual(sensitiveProfile)
			expect(cachedResult.name).toBe('Alice Smith')
			expect(cachedResult.ssn).toBe('123-45-6789')
			expect(cachedResult.meta.createdBy).toBe('admin-bob')
		})
	}

	it('unwraps double-layered responses when server already returns field-encrypted data', async () => {
		const cache = CMemoryCache.getInstance()
		const cipher = new CWebCryptoEncryptionProvider(secretKey)

		// Server returns an object where 'ssn' is already an encrypted envelope
		const innerSsnEnvelope = await cipher.encrypt('000-11-2222', {
			aad: 'aad:|record:rec-456|field:ssn'
		})
		const serverResponse = {
			id: 'rec-456',
			name: 'Charlie Brown',
			ssn: innerSsnEnvelope
		}

		const mockFetch = vi.fn().mockResolvedValue(serverResponse)
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid',
			fields: ['ssn']
		})

		// 1. Request writes full envelope wrapping the field-encrypted payload
		const result = await rp.request<any>('/api/patients/456')
		expect(result.ssn).toBe('000-11-2222')
		expect(result.name).toBe('Charlie Brown')

		// 2. Verify raw cache contains double-layered envelope
		const raw = JSON.stringify([...(CMemoryCache as any).storage.values()])
		expect(raw).not.toContain('Charlie Brown')
		expect(raw).not.toContain('000-11-2222')

		// 3. Read back from cache verifies both layers unwrap cleanly
		mockFetch.mockRejectedValue(new Error('Cache miss forced error'))
		const fromCache = await rp.request<any>('/api/patients/456')
		expect(fromCache).toEqual({
			id: 'rec-456',
			name: 'Charlie Brown',
			ssn: '000-11-2222'
		})
	})

	it('stores full envelopes as-is without double-wrapping when server returns __encrypted: true', async () => {
		const cache = CMemoryCache.getInstance()
		const cipher = new CWebCryptoEncryptionProvider(secretKey)

		const rawData = { id: 'patient-789', confidentialDiagnosis: 'Hypertension' }
		const serverEnvelope = await cipher.encrypt(rawData)

		const mockFetch = vi.fn().mockResolvedValue(serverEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid'
		})

		const result = await rp.request<any>('/api/medical-records')
		expect(result).toEqual(rawData)

		// Assert cache holds the exact server envelope ciphertext without double-wrapping
		const keys = await cache.getKeyList()
		expect(keys).toHaveLength(1)
		const cachedItem = await cache.get<any>(keys[0])

		expect(cachedItem.__encrypted).toBe(true)
		expect(cachedItem.ciphertext).toBe(serverEnvelope.ciphertext)
		expect(cachedItem.iv).toBe(serverEnvelope.iv)
	})

	it('preserves ciphertext in cache and returns ciphertext when decryptOnSSR is false', async () => {
		const cache = CApplicationCache.getInstance()
		CApplicationCache.clear()
		const cipher = new CWebCryptoEncryptionProvider(secretKey)

		const protectedInfo = { secretId: 'SEC-99', payload: 'classified' }
		const envelope = await cipher.encrypt(protectedInfo)

		const mockFetch = vi.fn().mockResolvedValue(envelope)
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid',
			decryptOnSSR: false // Disallow server-side plaintext exposure
		})

		const serverContext: IRequestOptions = {
			context: {
				event: {
					node: {
						req: { headers: { host: 'localhost:3000' } }
					}
				}
			}
		}

		// 1. Result on server must remain ciphertext
		const res = await rp.request<any>('/api/classified', serverContext)
		expect(res.__encrypted).toBe(true)
		expect(res.ciphertext).toBe(envelope.ciphertext)

		// 2. Cache at rest on server must also retain ciphertext
		const keys = await cache.getKeyList(serverContext.context)
		expect(keys.length).toBeGreaterThan(0)
		const cached = await cache.get<any>(keys[0], serverContext.context)
		expect(cached.__encrypted).toBe(true)
		expect(JSON.stringify(cached)).not.toContain('classified')
	})

	it('strips sensitive headers from uniqueKey and documents query string serialization', () => {
		const rp = new RequestProvider()
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid'
		})

		const options: IRequestOptions = {
			headers: {
				'Authorization': 'Bearer secret-jwt-token-12345',
				'Cookie': 'session_id=super-secret-session-cookie',
				'X-Custom-Client': 'PublicClientApp'
			},
			query: {
				page: 1,
				filter: 'active'
			}
		}

		const key = rp.getUniqueKey('/api/users', options)

		// Sensitive authentication headers MUST NOT leak into cache keys
		expect(key).not.toContain('secret-jwt-token-12345')
		expect(key).not.toContain('super-secret-session-cookie')

		// Non-sensitive headers and query parameters form the deterministic cache key
		expect(key).toContain('PublicClientApp')
		expect(key).toContain('filter')
		expect(key).toContain('active')
	})

	it('handles key rotation cleanly: key change invalidates cache key and triggers refetch', async () => {
		const cache = CMemoryCache.getInstance()
		const mockFetch = vi.fn()
			.mockResolvedValueOnce({ version: 1, text: 'Payload under Key 1' })
			.mockResolvedValueOnce({ version: 2, text: 'Payload under Key 2' })
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000)

		// 1. First key configuration
		rp.setEncryption({
			enabled: true,
			key: 'secret-key-phase-one-32-bytes!!!',
			kid: 'key-v1'
		})
		const res1 = await rp.request<any>('/api/versioned-doc')
		expect(res1.text).toBe('Payload under Key 1')
		expect(mockFetch).toHaveBeenCalledTimes(1)

		// 2. Rotate to new key (kid: 'key-v2')
		rp.setEncryption({
			enabled: true,
			key: 'secret-key-phase-two-32-bytes!!!',
			kid: 'key-v2'
		})

		// Because kid changed, getUniqueKey produces a distinct cache key.
		// It must refetch rather than trying to decrypt Key 1 data with Key 2 and failing.
		const res2 = await rp.request<any>('/api/versioned-doc')
		expect(res2.text).toBe('Payload under Key 2')
		expect(mockFetch).toHaveBeenCalledTimes(2)
	})

	it('unwraps outer cache envelope when requested with skipDecryption: true (BUG-020)', async () => {
		const cache = CMemoryCache.getInstance()
		const cipher = new CWebCryptoEncryptionProvider(secretKey)

		// Row with per-field ciphertext envelope (as returned by field-encrypted APIs)
		const innerSsnEnvelope = await cipher.encrypt('000-11-2222', {
			aad: 'aad:|record:rec-101|field:ssn'
		})
		const serverResponse = [
			{ id: 'rec-101', name: 'Alice', ssn: innerSsnEnvelope },
			{ id: 'rec-102', name: 'Bob', ssn: 'plain-ssn' }
		]

		const mockFetch = vi.fn().mockResolvedValue(serverResponse)
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			kid: 'test-kid',
			fields: ['ssn']
		})

		// 1. Initial request with skipDecryption: true populates cache with outer cache envelope
		const initialRes = await rp.request<any[]>('/api/records', { skipDecryption: true })
		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(Array.isArray(initialRes)).toBe(true)
		expect(initialRes).toHaveLength(2)
		expect(initialRes[0].ssn).toEqual(innerSsnEnvelope)

		// 2. Verify raw storage at rest contains outer ciphertext envelope
		const raw = JSON.stringify([...(CMemoryCache as any).storage.values()])
		expect(raw).toContain('__encrypted')
		expect(raw).not.toContain('Alice')

		// 3. Subsequent request from cache with skipDecryption: true
		// MUST unwrap the outer cache-at-rest envelope and return the array of rows with inner ciphertexts intact
		mockFetch.mockRejectedValue(new Error('Network offline — forced cache read'))
		const cachedRes = await rp.request<any[]>('/api/records', { skipDecryption: true })
		expect(Array.isArray(cachedRes)).toBe(true)
		expect(cachedRes).toHaveLength(2)
		expect(cachedRes[0].id).toBe('rec-101')
		expect(cachedRes[0].name).toBe('Alice')
		// Critical: inner per-field ciphertext envelope remains intact for lazy DataProvider decryption
		expect(cachedRes[0].ssn).toEqual(innerSsnEnvelope)
		expect(cachedRes[1].id).toBe('rec-102')
		expect(cachedRes[1].name).toBe('Bob')
	})

	describe('BUG-052: Request Context AAD Query Mismatch and Strict Decrypt Binding', () => {
		it('succeeds on initial fetch and subsequent cache hits when bindRequestContextAad and strict are enabled with query parameters', async () => {
			const cache = CMemoryCache.getInstance()
			const cipher = new CWebCryptoEncryptionProvider(secretKey)
			const rawUsers = [
				{ id: 'u-1', name: 'Alice' },
				{ id: 'u-2', name: 'Bob' }
			]
			const encryptedUsersEnvelope = await cipher.encrypt(rawUsers, {
				bindRequestContextAad: true,
				url: '/api/users?page=2&limit=10',
				method: 'GET'
			})

			const mockFetch = vi.fn().mockResolvedValue(encryptedUsersEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				bindRequestContextAad: true,
				strict: true
			})

			const requestOptions: IRequestOptions = {
				query: { page: 2, limit: 10 }
			}

			// 1. Initial fetch: server returns AAD-bound envelope, RequestProvider decrypts and caches it using effectiveUrl
			const initialResult = await rp.request<any[]>('/api/users', requestOptions)
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(initialResult).toEqual(rawUsers)

			// Verify cached data is encrypted with an outer envelope having aad: true
			const uniqueKey = rp.getUniqueKey('/api/users', requestOptions)
			const cachedEnvelope = await cache.get<any>(uniqueKey)
			expect(cachedEnvelope).toBeDefined()
			expect(cachedEnvelope.__encrypted).toBe(true)
			expect(cachedEnvelope.aad).toBe(true)

			// 2. Subsequent cache hit: network throws, cache entry is unwrapped using effectiveUrl with strict: true
			mockFetch.mockRejectedValue(new Error('Forced network error'))
			const cachedResult = await rp.request<any[]>('/api/users', requestOptions)
			expect(cachedResult).toEqual(rawUsers)
		})

		it('successfully decrypts outer transport envelope encrypted without request context AAD when strict: true and bindRequestContextAad is undefined/false', async () => {
			const cache = CMemoryCache.getInstance()
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const rawData = { orderId: 'ord-999', total: 150.00 }
			// Server returns an outer transport envelope encrypted without AAD (default bindRequestContextAad: false)
			const serverTransportEnvelope = await cipher.encrypt(rawData)
			expect(serverTransportEnvelope.__encrypted).toBe(true)
			expect(serverTransportEnvelope.aad).toBeUndefined()

			const mockFetch = vi.fn().mockResolvedValue(serverTransportEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				strict: true // strict: true without bindRequestContextAad
			})

			// 1. Initial request must decrypt without attempting to inject req:GET:... AAD
			const result = await rp.request<any>('/api/orders/999')
			expect(result).toEqual(rawData)
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// 2. Subsequent cache hit must also succeed under strict: true
			mockFetch.mockRejectedValue(new Error('Network offline'))
			const cachedResult = await rp.request<any>('/api/orders/999')
			expect(cachedResult).toEqual(rawData)
		})

		it('supports field-level decryption on cache hit with query parameters when bindRequestContextAad and strict are enabled', async () => {
			const cache = CMemoryCache.getInstance()
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			// Persisted field envelopes use record/field AAD decoupled from request method/URL,
			// while the outer cache-at-rest envelope binds req:GET:/api/patients?filter=active.
			const innerEnvelope = await cipher.encrypt('confidential-diagnosis', {
				aad: 'aad:|record:rec-123|field:notes'
			})
			const rawPayload = {
				id: 'rec-123',
				notes: innerEnvelope
			}

			const mockFetch = vi.fn().mockResolvedValue(rawPayload)
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				fields: ['notes'],
				bindRequestContextAad: true,
				strict: true
			})

			const requestOptions: IRequestOptions = {
				query: { filter: 'active' }
			}

			const initial = await rp.request<any>('/api/patients', requestOptions)
			expect(initial.notes).toBe('confidential-diagnosis')

			// Verify outer cached envelope still enforces request-context AAD binding
			const uniqueKey = rp.getUniqueKey('/api/patients', requestOptions)
			const cachedOuter = await cache.get<any>(uniqueKey)
			expect(cachedOuter.__encrypted).toBe(true)
			expect(cachedOuter.aad).toBe(true)
			await expect(
				cipher.decryptValue(cachedOuter, {
					url: '/api/patients?filter=archived',
					method: 'GET',
					bindRequestContextAad: true,
					strict: true
				})
			).rejects.toThrow()

			mockFetch.mockRejectedValue(new Error('Offline'))
			const cached = await rp.request<any>('/api/patients', requestOptions)
			expect(cached.notes).toBe('confidential-diagnosis')
		})
	})
})

