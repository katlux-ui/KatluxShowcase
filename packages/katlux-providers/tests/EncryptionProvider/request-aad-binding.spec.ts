import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AEncryptionProvider, normalizeUrl } from '../../services/EncryptionProvider/AEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'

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

		it('filters out transient tracking and cache-busting query parameters', () => {
			const dirtyUrl = '/api/users?utm_source=twitter&b=2&_t=123456789&a=1&fbclid=XYZ&gclid=123&utm_medium=cpc'
			expect(normalizeUrl(dirtyUrl)).toBe('/api/users?a=1&b=2')
		})

		it('removes query delimiter when only transient tracking params were present', () => {
			const allTransient = '/api/users?_t=99999&utm_campaign=winter_promo&fbclid=abc'
			expect(normalizeUrl(allTransient)).toBe('/api/users')
		})
	})

	describe('Decoupling HTTP Method from Persistent Field Envelopes (WebCrypto)', () => {
		it('allows decrypting persistent field-level ciphertexts over GET that were written over POST (default bindRequestContextAad: false)', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'usr_101',
				name: 'Alice',
				ssn: '123-45-6789',
				salary: 95000
			}

			// Written via POST /api/users with persistent field AAD (bindRequestContextAad: false)
			const encryptedPostRecord = await cipher.encrypt(record, {
				url: '/api/users',
				method: 'POST',
				bindRequestContextAad: false,
				fields: ['ssn', 'salary']
			})

			// Public fields remain intact
			expect(encryptedPostRecord.id).toBe('usr_101')
			expect(encryptedPostRecord.name).toBe('Alice')
			expect(encryptedPostRecord.ssn.__encrypted).toBe(true)
			expect(encryptedPostRecord.salary.__encrypted).toBe(true)

			// Decrypting the persistent record via GET /api/users/usr_101 succeeds
			const decryptedGetRecord = await cipher.decrypt(encryptedPostRecord, {
				url: '/api/users/usr_101',
				method: 'GET',
				bindRequestContextAad: false,
				fields: ['ssn', 'salary']
			})

			expect(decryptedGetRecord).toEqual(record)

			// When bindRequestContextAad: true IS enabled, request context IS enforced on field envelopes (BUG-097)
			const reqBoundRecord = await cipher.encrypt(record, {
				url: '/api/users?t=1',
				method: 'GET',
				bindRequestContextAad: true,
				fields: ['ssn', 'salary']
			})
			await expect(
				cipher.decrypt(reqBoundRecord, {
					url: '/api/users?t=2',
					method: 'GET',
					bindRequestContextAad: true,
					fields: ['ssn', 'salary']
				})
			).rejects.toThrow()
		})

		it('supports valueEncryption: true across POST vs GET when bindRequestContextAad: false and enforces request AAD when true', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const record = {
				email: 'alice@example.com',
				secretNote: 'Top secret project 42'
			}

			const postEncrypted = await cipher.encrypt(record, {
				url: '/api/records?_t=987654321',
				method: 'POST',
				bindRequestContextAad: false,
				valueEncryption: true
			})

			expect(postEncrypted.email.__encrypted).toBe(true)
			expect(postEncrypted.secretNote.__encrypted).toBe(true)

			// Decrypt over GET with different URL and query
			const getDecrypted = await cipher.decrypt(postEncrypted, {
				url: '/api/records/usr_202?fields=all',
				method: 'GET',
				bindRequestContextAad: false,
				valueEncryption: true
			})

			expect(getDecrypted).toEqual(record)

			// When bindRequestContextAad: true, valueEncryption: true enforces request URL + query
			const reqBound = await cipher.encrypt(record, {
				url: '/api/records?t=1',
				method: 'GET',
				bindRequestContextAad: true,
				valueEncryption: true
			})
			expect(await cipher.decrypt(reqBound, {
				url: '/api/records?t=1',
				method: 'GET',
				bindRequestContextAad: true,
				valueEncryption: true
			})).toEqual(record)
			await expect(
				cipher.decrypt(reqBound, {
					url: '/api/records?t=2',
					method: 'GET',
					bindRequestContextAad: true,
					valueEncryption: true
				})
			).rejects.toThrow()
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
		it('allows decrypting persistent field ciphertexts over GET that were written over POST in NodeCrypto', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'node_505',
				role: 'Admin',
				apiKey: 'sk_live_secret_token_123'
			}

			// POST encryption with persistent field AAD (bindRequestContextAad: false)
			const postEncrypted = await nodeCipher.encrypt(record, {
				url: '/api/credentials',
				method: 'POST',
				bindRequestContextAad: false,
				fields: ['apiKey']
			})

			expect(postEncrypted.apiKey.__encrypted).toBe(true)

			// GET decryption succeeds
			const getDecrypted = await nodeCipher.decrypt(postEncrypted, {
				url: '/api/credentials/node_505',
				method: 'GET',
				bindRequestContextAad: false,
				fields: ['apiKey']
			})

			expect(getDecrypted).toEqual(record)
		})

		it('supports synchronous NodeCrypto field decryption across POST and GET context', () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider(secretKey)

			const record = {
				id: 'sync_999',
				token: 'bearer_sync_token_456'
			}

			const postEncrypted = nodeCipher.encryptSync(record, {
				url: '/api/tokens',
				method: 'POST',
				bindRequestContextAad: false,
				fields: ['token']
			})

			const getDecrypted = nodeCipher.decryptSync(postEncrypted, {
				url: '/api/tokens/sync_999',
				method: 'GET',
				bindRequestContextAad: false,
				fields: ['token']
			})

			expect(getDecrypted).toEqual(record)
		})
	})

	describe('Outer Transport Payload Replay Protection with Deterministic URL Normalization', () => {
		it('successfully decrypts transport envelopes when query parameters are reordered or contain transient tracking params', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKey)

			const transportPayload = {
				transactionId: 'tx_777',
				amount: 500
			}

			// Encrypted for POST with query parameters and tracking flags
			const encrypted = await cipher.encrypt(transportPayload, {
				url: '/api/transfers?b=2&utm_source=email&a=1&_t=123456789',
				method: 'POST',
				bindRequestContextAad: true
			})

			// Decrypting with normalized equivalent URL (reordered query, different transient tracking flag)
			const decrypted = await cipher.decrypt(encrypted, {
				url: '/api/transfers?a=1&fbclid=abc_xyz&b=2',
				method: 'POST',
				bindRequestContextAad: true
			})

			expect(decrypted).toEqual(transportPayload)
		})

		it('rejects transport envelopes when HTTP method or non-transient query params mismatch', async () => {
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

	describe('RequestProvider End-to-End POST Mutation and GET Fetch', () => {
		beforeEach(() => {
			vi.restoreAllMocks()
		})

		it('supports field-level encryption across request() mutations and fetches', async () => {
			const mockDb: Record<string, any> = {}

			// Mock $fetch to simulate server storing encrypted field payload and returning it on GET
			const mockFetch = vi.fn().mockImplementation((requestUrl: string, opts: any) => {
				const method = opts?.method || 'GET'
				if (method === 'POST') {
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
				bindRequestContextAad: false,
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

			// 2. GET fetch reading record with different method and URL path
			const fetched = await rp.request<any>('/api/companies/rec_42', {
				method: 'GET'
			})

			expect(fetched).toEqual({
				id: 'rec_42',
				name: 'Acme Corp',
				taxNumber: 'TAX-999-XYZ'
			})
		})
	})
})
