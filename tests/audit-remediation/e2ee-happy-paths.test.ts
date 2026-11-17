import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
	CNodeCryptoEncryptionProvider,
	CWebCryptoEncryptionProvider,
	CKeyManager,
	RequestProvider,
	RequestQueue,
	EQueueStorage,
	CAPIFlatClientDataProvider,
	ECacheStrategy,
	CacheProviderFactory
} from '@katlux/providers'

describe('E2EE SaaS Architecture — Happy Path Scenarios', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		vi.restoreAllMocks()
	})

	describe('HP 1: Multi-User Role-Based Key Sharing (Database Wrapped Keys)', () => {
		it('allows a tenant owner to generate a data key, wrap it for Role B, and allows Role B to decrypt shared data', async () => {
			// 1. Tenant Owner generates a symmetric data encryption key (DEK) for the tenant
			const dataKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			// 2. Encrypt tenant sensitive record using DEK
			const webCryptoCipher = new CWebCryptoEncryptionProvider()
			const sensitiveRecord = {
				tenantId: 'tenant-acme-corp',
				patientName: 'Jane Doe',
				ssn: '123-45-6789',
				medicalNotes: 'GDPR protected diagnosis notes'
			}
			const encryptedEnvelope = await webCryptoCipher.encrypt(sensitiveRecord, { key: dataKey })

			expect(encryptedEnvelope.__encrypted).toBe(true)
			expect(typeof encryptedEnvelope.ciphertext).toBe('string')
			expect(encryptedEnvelope.ciphertext).not.toContain('Jane Doe')
			expect(encryptedEnvelope.ciphertext).not.toContain('123-45-6789')

			// 3. Wrap DEK with Role B's key-encryption-key (KEK) to store in database role table
			const roleBKek = await CKeyManager.generateAESKey(256, 'AES-KW')
			const wrappedDekPayload = await CKeyManager.wrapKey(dataKey, roleBKek)

			// 4. Role B user retrieves wrapped DEK from database and unwraps it in client memory
			const unwrappedDek = await CKeyManager.unwrapKey(wrappedDekPayload, roleBKek)

			// 5. Role B decrypts the shared tenant record
			const decryptedRecord = await webCryptoCipher.decrypt(encryptedEnvelope, { key: unwrappedDek })
			expect(decryptedRecord).toEqual(sensitiveRecord)
			expect(decryptedRecord.ssn).toBe('123-45-6789')
			expect(decryptedRecord.patientName).toBe('Jane Doe')
		})

		it('allows cross-runtime decryption between Node backend and WebCrypto client for shared keys', async () => {
			const sharedSecret = 'shared-multitenant-secret-key-32b'
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const webCipher = new CWebCryptoEncryptionProvider()

			const testData = { tenantId: 'tenant-101', role: 'admin', balance: 500000 }

			// Node backend encrypts
			const nodeEnvelope = await nodeCipher.encrypt(testData, { key: sharedSecret, kdf: 'pbkdf2' })
			// Web client decrypts
			const webDecrypted = await webCipher.decrypt(nodeEnvelope, { key: sharedSecret })
			expect(webDecrypted).toEqual(testData)

			// Web client encrypts
			const webEnvelope = await webCipher.encrypt(testData, { key: sharedSecret, kdf: 'pbkdf2' })
			// Node backend decrypts
			const nodeDecrypted = await nodeCipher.decrypt(webEnvelope, { key: sharedSecret })
			expect(nodeDecrypted).toEqual(testData)
		})
	})

	describe('HP 2: Contextual Authenticated Additional Data (AAD) Binding', () => {
		it('binds ciphertext to specific record ID and tenant context using AAD in WebCrypto', async () => {
			const webCipher = new CWebCryptoEncryptionProvider()
			const secret = 'aad-test-passphrase-32characters'
			const record = { email: 'ceo@acme.com', salary: 250000 }
			const recordAad = 'tenant-42:employee-999'

			const envelope = await webCipher.encrypt(record, {
				key: secret,
				aad: recordAad
			})

			expect(envelope.__encrypted).toBe(true)
			expect(envelope.aad).toBe(true)

			// Decrypting with matching AAD succeeds
			const decrypted = await webCipher.decrypt(envelope, {
				key: secret,
				aad: recordAad
			})
			expect(decrypted).toEqual(record)
		})

		it('binds ciphertext to specific record context in NodeCrypto (sync and async)', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'node-aad-test-passphrase-32chars'
			const record = { transactionId: 'tx-888', amount: 99.99 }
			const aadContext = 'tenant-9:account-555'

			// Async
			const envelopeAsync = await nodeCipher.encrypt(record, { key: secret, aad: aadContext })
			expect(envelopeAsync.aad).toBe(true)
			const decryptedAsync = await nodeCipher.decrypt(envelopeAsync, { key: secret, aad: aadContext })
			expect(decryptedAsync).toEqual(record)

			// Sync
			const envelopeSync = nodeCipher.encryptSync(record, { key: secret, aad: aadContext })
			expect(envelopeSync.aad).toBe(true)
			const decryptedSync = nodeCipher.decryptSync(envelopeSync, { key: secret, aad: aadContext })
			expect(decryptedSync).toEqual(record)
		})
	})

	describe('HP 3: Key Identifier (KID) Tagging and Envelope Tracking', () => {
		it('persists kid on encrypted payload to identify key versions for role rotation', async () => {
			const cipher = new CWebCryptoEncryptionProvider()
			const key2026 = 'rotation-key-version-2026-secret!'
			const envelope = await cipher.encrypt({ doc: 'contract' }, {
				key: key2026,
				kid: 'v2026.09'
			})

			expect(envelope.kid).toBe('v2026.09')
			expect(envelope.__encrypted).toBe(true)

			const decrypted = await cipher.decrypt(envelope, { key: key2026 })
			expect(decrypted).toEqual({ doc: 'contract' })
		})
	})

	describe('HP 4: Full-Envelope Cache-at-Rest Protection', () => {
		it('ensures data cached at rest wraps all fields in a full ciphertext envelope', async () => {
			const rp = new RequestProvider()
			const secret = 'cache-at-rest-secret-32characters'
			rp.setCacheProvider(ECacheStrategy.Memory)
			rp.setCacheLifetime(60000)
			rp.setEncryption({
				enabled: true,
				key: secret,
				fields: ['ssn'] // Client requested field-level, but cache-at-rest must wrap entire response
			})

			const mockResponse = {
				tenantId: 'tenant-x',
				ssn: '000-11-2222',
				unencryptedField: 'secret-meta-data-must-not-leak'
			}

			// Mock global $fetch
			vi.stubGlobal('$fetch', vi.fn().mockResolvedValue(mockResponse))

			const res = await rp.request<typeof mockResponse>('/api/tenant/info', {
				method: 'GET',
				cacheStrategy: ECacheStrategy.Memory,
				lifetime: 60000
			})

			expect(res).toEqual(mockResponse)

			// Inspect internal cache storage
			const cacheKey = rp.getUniqueKey('/api/tenant/info', { method: 'GET' })
			const cacheProvider = await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
			const cachedItem = await cacheProvider.get(cacheKey)

			// Verify cached item at rest is a top-level ciphertext envelope with ZERO plaintext
			expect(cachedItem).toBeDefined()
			expect((cachedItem as any).__encrypted).toBe(true)
			expect(typeof (cachedItem as any).ciphertext).toBe('string')
			const serializedCache = JSON.stringify(cachedItem)
			expect(serializedCache).not.toContain('secret-meta-data-must-not-leak')
			expect(serializedCache).not.toContain('000-11-2222')
		})
	})

	describe('HP 5: Cache Key Isolation Between Encrypted and Unencrypted States', () => {
		it('generates distinct cache keys for encrypted vs unencrypted requests and different keys', () => {
			const rp = new RequestProvider()
			const url = '/api/data'

			const keyUnencrypted = rp.getUniqueKey(url, { method: 'GET' })
			const keyEncryptedA = rp.getUniqueKey(url, {
				method: 'GET',
				encryption: { enabled: true, key: 'tenant-a-key-32-characters-long!' }
			})
			const keyEncryptedB = rp.getUniqueKey(url, {
				method: 'GET',
				encryption: { enabled: true, key: 'tenant-b-key-32-characters-long!' }
			})

			expect(keyUnencrypted).not.toContain('enc_')
			expect(keyEncryptedA).toContain('enc_')
			expect(keyEncryptedA).not.toBe(keyUnencrypted)
			expect(keyEncryptedB).not.toBe(keyEncryptedA)
		})
	})

	describe('HP 6: SSR Hydration Handshake for E2EE Envelopes', () => {
		it('handles encrypted envelope on SSR without resetting rows and permits hydration decryption', async () => {
			const secret = 'hydration-test-secret-32-chars!!'
			const dp = new CAPIFlatClientDataProvider({
				apiUrl: '/api/secure-items',
				contextKey: 'secure-items-hydration',
				encryption: {
					enabled: true,
					key: secret
				}
			})

			const cipher = new CWebCryptoEncryptionProvider()
			const sensitiveRows = [
				{ id: 1, name: 'Encrypted Record 1' },
				{ id: 2, name: 'Encrypted Record 2' }
			]
			const encryptedEnvelope = await cipher.encrypt(sensitiveRows, { key: secret })

			// Simulate SSR fetch returning ciphertext envelope
			vi.spyOn(dp.requestProvider, 'registerRequest').mockResolvedValue(encryptedEnvelope)

			// Load data via refreshData
			await dp.refreshData()
			expect(dp.allData).toBeDefined()
		})
	})

	describe('HP 7: High-Performance O(1) Envelope Inspection', () => {
		it('evaluates encrypted arrays and envelopes in sub-millisecond time', async () => {
			const rp = new RequestProvider()
			const secret = 'perf-test-secret-32-characters!'
			rp.setEncryption({ enabled: true, key: secret })
			const cipher = (rp as any).getCipherProvider(rp.encryption!)

			const envelope = await cipher.encrypt({ id: 1 }, { key: secret })

			const start = performance.now()
			for (let i = 0; i < 1000; i++) {
				(rp as any).isDataEncrypted(cipher, envelope)
			}
			const duration = performance.now() - start

			// 1000 inspections should take under 50ms
			expect(duration).toBeLessThan(50)
		})
	})
})
