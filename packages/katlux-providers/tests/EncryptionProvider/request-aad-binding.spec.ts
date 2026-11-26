import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AEncryptionProvider, normalizeUrl } from '#providers/EncryptionProvider/AEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'

describe('BUG-024: Request AAD Context Binding & POST vs GET Field Decryption', () => {
	const secretKey = 'test-secret-key-32-chars-length!'

	describe('Deterministic URL Normalization (normalizeUrl)', () => {
		it('normalizes empty or non-string inputs safely', () => {
			expect(normalizeUrl()).toBe('')
			expect(normalizeUrl('')).toBe('')
			expect(normalizeUrl('   ')).toBe('')
			expect(normalizeUrl(undefined)).toBe('')
		})

		it('normalizes path slashes (collapsing duplicates, stripping trailing slashes)', () => {
			expect(normalizeUrl('/api/users')).toBe('/api/users')
			expect(normalizeUrl('/api/users/')).toBe('/api/users')
			expect(normalizeUrl('/api//v1///users//')).toBe('/api/v1/users')
			expect(normalizeUrl('/')).toBe('/')
			expect(normalizeUrl('api/users')).toBe('/api/users')
		})

		it('strips URL hash fragments', () => {
			expect(normalizeUrl('/api/users#heading')).toBe('/api/users')
			expect(normalizeUrl('/api/users?sort=asc#results')).toBe('/api/users?sort=asc')
		})

		it('normalizes absolute URLs (lowercasing origin, removing default ports 80/443)', () => {
			expect(normalizeUrl('HTTPS://API.Example.COM:443/api/v1/users/')).toBe('https://api.example.com/api/v1/users')
			expect(normalizeUrl('http://localhost:80/api/items')).toBe('http://localhost/api/items')
			expect(normalizeUrl('https://localhost:8443/api/items')).toBe('https://localhost:8443/api/items')
		})

		it('lexicographically sorts query parameters deterministically', () => {
			expect(normalizeUrl('/api/users?z=1&a=2&m=3')).toBe('/api/users?a=2&m=3&z=1')
			expect(normalizeUrl('/api/users?tag=vue&tag=javascript')).toBe('/api/users?tag=javascript&tag=vue')
		})

		it('preserves cb, timestamp, _, _t, and all other query parameters by default', () => {
			const urlWithParams = '/api/users?timestamp=1700000000&b=2&_t=123456789&cb=abc&_=99&a=1'
			expect(normalizeUrl(urlWithParams)).toBe('/api/users?_=99&_t=123456789&a=1&b=2&cb=abc&timestamp=1700000000')
		})

		it('strips query parameters only when explicitly configured via stripQueryParams', () => {
			const dirtyUrl = '/api/users?utm_source=twitter&b=2&_t=123456789&cb=v1&timestamp=55&_=1&a=1&fbclid=XYZ&utm_medium=cpc'
			expect(
				normalizeUrl(dirtyUrl, { stripQueryParams: ['_t', 'cb', 'timestamp', '_', 'fbclid', 'utm_*'] })
			).toBe('/api/users?a=1&b=2')
		})

		it('removes query delimiter when all query parameters were explicitly stripped', () => {
			const allConfigured = '/api/users?_t=99999&utm_campaign=winter_promo&fbclid=abc'
			expect(
				normalizeUrl(allConfigured, { stripQueryParams: ['_t', 'utm_*', 'fbclid'] })
			).toBe('/api/users')
		})
	})

	describe('Decoupling HTTP Method from Persistent Field Envelopes (WebCrypto)', () => {
		it('allows decrypting persistent field-level ciphertexts over GET that were written over POST/PUT even with bindRequestContextAad: true', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'usr_101',
				name: 'Alice',
				ssn: '123-45-6789',
				salary: 95000
			}

			// Written via POST /api/users with bindRequestContextAad: true enabled
			const encryptedPostRecord = await cipher.encrypt(record, {
				url: '/api/users',
				method: 'POST',
				bindRequestContextAad: true,
				strict: true,
				fields: ['ssn', 'salary']
			})

			// Public fields remain intact
			expect(encryptedPostRecord.id).toBe('usr_101')
			expect(encryptedPostRecord.name).toBe('Alice')
			expect(encryptedPostRecord.ssn.__encrypted).toBe(true)
			expect(encryptedPostRecord.salary.__encrypted).toBe(true)

			// Decrypting the persistent record via GET /api/users/usr_101 succeeds cleanly
			const decryptedGetRecord = await cipher.decrypt(encryptedPostRecord, {
				url: '/api/users/usr_101?include=details',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true,
				fields: ['ssn', 'salary']
			})
			expect(decryptedGetRecord).toEqual(record)

			// Written via PUT /api/users/usr_101 also decrypts cleanly over GET /api/users?page=1
			const encryptedPutRecord = await cipher.encrypt(record, {
				url: '/api/users/usr_101',
				method: 'PUT',
				bindRequestContextAad: true,
				strict: true,
				fields: ['ssn', 'salary']
			})
			const decryptedFromPut = await cipher.decrypt(encryptedPutRecord, {
				url: '/api/users?page=1',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true,
				fields: ['ssn', 'salary']
			})
			expect(decryptedFromPut).toEqual(record)

			// Single-field encryptField/decryptField also decouples HTTP method/URL
			const fieldEnv = await cipher.encryptField('123-45-6789', {
				recordId: 'usr_101',
				fieldName: 'ssn',
				url: '/api/users',
				method: 'POST',
				bindRequestContextAad: true
			})
			expect(await cipher.decryptField(fieldEnv, {
				recordId: 'usr_101',
				fieldName: 'ssn',
				url: '/api/users/usr_101',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true
			})).toBe('123-45-6789')
		})

		it('supports valueEncryption: true across POST/PUT vs GET even when bindRequestContextAad: true', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const record = {
				email: 'alice@example.com',
				secretNote: 'Top secret project 42'
			}

			const postEncrypted = await cipher.encrypt(record, {
				url: '/api/records?_t=987654321',
				method: 'POST',
				bindRequestContextAad: true,
				valueEncryption: true
			})

			expect(postEncrypted.email.__encrypted).toBe(true)
			expect(postEncrypted.secretNote.__encrypted).toBe(true)

			// Decrypt over GET with different URL and query succeeds
			const getDecrypted = await cipher.decrypt(postEncrypted, {
				url: '/api/records/rec_202?fields=all',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true,
				valueEncryption: true
			})

			expect(getDecrypted).toEqual(record)
		})

		it('preserves persistent entity identity (prevents record and column transposition attacks)', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const record1 = { id: 'usr_001', ssn: '000-00-0001' }
			const encrypted1 = await cipher.encrypt(record1, {
				url: '/api/users',
				method: 'POST',
				bindRequestContextAad: true,
				fields: ['ssn']
			})

			// Swapping ssn envelope into record with different ID fails decryption
			const swappedRecord = { id: 'usr_002', ssn: encrypted1.ssn }
			await expect(
				cipher.decrypt(swappedRecord, {
					url: '/api/users/usr_002',
					method: 'GET',
					bindRequestContextAad: true,
					fields: ['ssn']
				})
			).rejects.toThrow()
		})
	})

	describe('Decoupling HTTP Method from Persistent Field Envelopes (NodeCrypto)', () => {
		it('allows decrypting persistent field ciphertexts over GET that were written over POST/PUT with bindRequestContextAad: true in NodeCrypto', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'node_505',
				role: 'Admin',
				apiKey: 'sk_live_secret_token_123'
			}

			// POST encryption with bindRequestContextAad: true enabled
			const postEncrypted = await nodeCipher.encrypt(record, {
				url: '/api/credentials',
				method: 'POST',
				bindRequestContextAad: true,
				strict: true,
				fields: ['apiKey']
			})

			expect(postEncrypted.apiKey.__encrypted).toBe(true)

			// GET decryption succeeds with different method and URL
			const getDecrypted = await nodeCipher.decrypt(postEncrypted, {
				url: '/api/credentials/node_505',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true,
				fields: ['apiKey']
			})

			expect(getDecrypted).toEqual(record)
		})

		it('supports synchronous NodeCrypto field decryption across POST/PUT and GET context with bindRequestContextAad: true', () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'sync_999',
				token: 'bearer_sync_token_456'
			}

			const putEncrypted = nodeCipher.encryptSync(record, {
				url: '/api/tokens/sync_999',
				method: 'PUT',
				bindRequestContextAad: true,
				strict: true,
				fields: ['token']
			})

			const getDecrypted = nodeCipher.decryptSync(putEncrypted, {
				url: '/api/tokens?active=1',
				method: 'GET',
				bindRequestContextAad: true,
				strict: true,
				fields: ['token']
			})

			expect(getDecrypted).toEqual(record)
		})
	})

	describe('Outer Transport Payload Replay Protection with Deterministic URL Normalization', () => {
		it('successfully decrypts transport envelopes when query parameters are reordered and rejects cb, timestamp, _, and _t tampering by default', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const transportPayload = {
				transactionId: 'tx_777',
				amount: 500
			}

			// Encrypted for POST with query parameters including cb, timestamp, _, _t
			const encrypted = await cipher.encrypt(transportPayload, {
				url: '/api/transfers?b=2&cb=v1&timestamp=1700000000&_=1&a=1&_t=123456789',
				method: 'POST',
				bindRequestContextAad: true
			})

			// Positive: reordered equivalent URL decrypts cleanly
			const decrypted = await cipher.decrypt(encrypted, {
				url: '/api/transfers?a=1&_t=123456789&_=1&timestamp=1700000000&cb=v1&b=2',
				method: 'POST',
				bindRequestContextAad: true
			})
			expect(decrypted).toEqual(transportPayload)

			// Negative: mutating any of cb, timestamp, _, or _t rejects by default
			for (const tamperedUrl of [
				'/api/transfers?b=2&cb=v2&timestamp=1700000000&_=1&a=1&_t=123456789',
				'/api/transfers?b=2&cb=v1&timestamp=1700000001&_=1&a=1&_t=123456789',
				'/api/transfers?b=2&cb=v1&timestamp=1700000000&_=2&a=1&_t=123456789',
				'/api/transfers?b=2&cb=v1&timestamp=1700000000&_=1&a=1&_t=999999999'
			]) {
				await expect(
					cipher.decrypt(encrypted, {
						url: tamperedUrl,
						method: 'POST',
						bindRequestContextAad: true
					})
				).rejects.toThrow()
			}

			// Explicit opt-in: aadStripQueryParams strips only configured parameters
			const strippedEncrypted = await cipher.encrypt(transportPayload, {
				url: '/api/transfers?b=2&_t=111&cb=old&a=1',
				method: 'POST',
				bindRequestContextAad: true,
				aadStripQueryParams: ['_t', 'cb']
			})
			expect(await cipher.decrypt(strippedEncrypted, {
				url: '/api/transfers?a=1&_t=999&cb=new&b=2',
				method: 'POST',
				bindRequestContextAad: true,
				aadStripQueryParams: ['_t', 'cb']
			})).toEqual(transportPayload)
		})

		it('rejects transport envelopes when HTTP method or non-stripped query params mismatch', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const transportPayload = { sensitiveAction: 'delete-all' }
			const encrypted = await cipher.encrypt(transportPayload, {
				url: '/api/actions?target=records',
				method: 'POST',
				bindRequestContextAad: true
			})

			// Method mismatch fails
			await expect(
				cipher.decrypt(encrypted, {
					url: '/api/actions?target=records',
					method: 'GET',
					bindRequestContextAad: true
				})
			).rejects.toThrow()

			// Query param value mismatch fails
			await expect(
				cipher.decrypt(encrypted, {
					url: '/api/actions?target=users',
					method: 'POST',
					bindRequestContextAad: true
				})
			).rejects.toThrow()
		})
	})

	describe('RequestProvider End-to-End POST/PUT Mutation and GET Fetch', () => {
		beforeEach(() => {
			vi.restoreAllMocks()
		})

		it('supports field-level encryption across POST/PUT mutations and GET fetches even with bindRequestContextAad: true and strict: true', async () => {
			const mockDb: Record<string, any> = {}

			// Mock $fetch to simulate server storing encrypted field payload and returning it on GET
			const mockFetch = vi.fn().mockImplementation((_requestUrl: string, opts: any) => {
				const method = opts?.method || 'GET'
				if (method === 'POST' || method === 'PUT') {
					mockDb['rec_42'] = opts.body
					return Promise.resolve({ ok: true, id: 'rec_42' })
				}
				if (method === 'GET') {
					return Promise.resolve(mockDb['rec_42'])
				}
				return Promise.resolve(null)
			})
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider()
			rp.setEncryption({
				enabled: true,
				key: secretKey,
				bindRequestContextAad: true,
				strict: true,
				fields: ['taxNumber']
			})

			// 1. POST mutation writing record
			await rp.request('/api/companies', {
				method: 'POST',
				body: { id: 'rec_42', name: 'Acme Corp', taxNumber: 'TAX-999-XYZ' }
			})

			// Verify outbound body has encrypted field
			expect(mockDb['rec_42'].taxNumber.__encrypted).toBe(true)
			expect(mockDb['rec_42'].name).toBe('Acme Corp')

			// 2. GET fetch reading record with different method and URL path succeeds cleanly
			const fetchedAfterPost = await rp.request<any>('/api/companies/rec_42', {
				method: 'GET',
				query: { view: 'full' }
			})
			expect(fetchedAfterPost).toEqual({
				id: 'rec_42',
				name: 'Acme Corp',
				taxNumber: 'TAX-999-XYZ'
			})

			// 3. PUT mutation updating record also decrypts cleanly on subsequent GET
			await rp.request('/api/companies/rec_42', {
				method: 'PUT',
				body: { id: 'rec_42', name: 'Acme Corp', taxNumber: 'TAX-NEW-777' }
			})
			const fetchedAfterPut = await rp.request<any>('/api/companies', {
				method: 'GET'
			})
			expect(fetchedAfterPut).toEqual({
				id: 'rec_42',
				name: 'Acme Corp',
				taxNumber: 'TAX-NEW-777'
			})
		})
	})
})
