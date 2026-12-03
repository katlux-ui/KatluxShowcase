import { describe, it, expect } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { createEncryptionProvider } from '#providers/EncryptionProvider/encryptionFactory'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { getSubtleCrypto } from '#providers/EncryptionProvider/cryptoUtils'
import * as crypto from 'node:crypto'

describe('BUG-068: Cryptographic Core Engine - Strict Mode Raw/CryptoKey, _warmedKey, Plaintext Detection', () => {
	describe('1. Strict Mode with Raw 256-bit AES Keys & CryptoKeys', () => {
		it('encrypts and decrypts with a raw 256-bit CryptoKey under strict: true without ERR_INSECURE_KDF', async () => {
			const subtle = getSubtleCrypto()
			const cryptoKey = await subtle.generateKey(
				{ name: 'AES-GCM', length: 256 },
				true,
				['encrypt', 'decrypt']
			)

			const provider = new CWebCryptoEncryptionProvider(cryptoKey)
			const plaintext = { sensitive: 'high-entropy-crypto-key-data' }

			const encrypted = await provider.encrypt(plaintext, { strict: true })
			expect(encrypted.__encrypted).toBe(true)
			expect(encrypted.kdf).toBeUndefined()

			const decrypted = await provider.decrypt(encrypted, { strict: true })
			expect(decrypted).toEqual(plaintext)
		})

		it('encrypts and decrypts with a raw 32-byte Uint8Array under strict: true without ERR_INSECURE_KDF', async () => {
			const rawBytes = crypto.randomBytes(32)
			const provider = new CWebCryptoEncryptionProvider(new Uint8Array(rawBytes))
			const plaintext = { balance: 42000 }

			const encrypted = await provider.encrypt(plaintext, { strict: true })
			expect(encrypted.__encrypted).toBe(true)
			expect(encrypted.kdf).toBeUndefined()

			const decrypted = await provider.decrypt(encrypted, { strict: true })
			expect(decrypted).toEqual(plaintext)
		})

		it('encrypts and decrypts with a raw 32-byte Buffer in NodeCrypto under strict: true without ERR_INSECURE_KDF', async () => {
			const rawKey = crypto.randomBytes(32)
			const nodeProvider = new CNodeCryptoEncryptionProvider(rawKey)
			const plaintext = { secret: 'node-raw-32-byte-secret' }

			const encrypted = nodeProvider.encryptSync(plaintext, { strict: true })
			expect(encrypted.__encrypted).toBe(true)
			expect(encrypted.kdf).toBeUndefined()

			const decrypted = nodeProvider.decryptSync(encrypted, { strict: true })
			expect(decrypted).toEqual(plaintext)
		})

		it('strictly rejects kdf: "none" and missing kdf for string passphrases unless allowInsecureKdf: true', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const provider = new CWebCryptoEncryptionProvider('human-readable-passphrase')

			// Synthetic envelope with kdf missing (legacy unsalted SHA-256)
			const legacyEnvelope = {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'dGVzdA==',
				iv: 'MDEyMzQ1Njc4OWFi'
			}

			// Under strict: true, rejected with ERR_INSECURE_KDF
			await expect(
				provider.decrypt(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Synthetic envelope with explicit kdf: "none"
			const envelopeKdfNone = {
				...legacyEnvelope,
				kdf: 'none'
			}
			await expect(
				provider.decrypt(envelopeKdfNone, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			// With allowInsecureKdf: true, does not fail with ERR_INSECURE_KDF (will fail on auth tag/decryption)
			await expect(
				provider.decrypt(legacyEnvelope, { strict: true, allowInsecureKdf: true })
			).rejects.not.toThrow(/ERR_INSECURE_KDF/)
		})
	})

	describe('2. _warmedKey Pinning and Options Mutation', () => {
		it('does not mutate caller options with _warmedKey and re-derives when options.key rotates', async () => {
			const provider = new CWebCryptoEncryptionProvider()
			const options: any = { strict: true, key: 'first-secret-key-2026' }

			// Warm the key
			await provider.warmupKey(options)

			// Caller options object MUST NOT be mutated with internal _warmedKey artifact
			expect(options._warmedKey).toBeUndefined()

			// Rotate key on the reused options object
			options.key = 'rotated-second-secret-key-2026'

			// Encrypt with rotated key
			const payload = { data: 'confidential' }
			const encrypted = await provider.encrypt(payload, options)

			// Subsequent decryption with rotated key must succeed
			const decryptedWithNewKey = await provider.decrypt(encrypted, { key: 'rotated-second-secret-key-2026' })
			expect(decryptedWithNewKey).toEqual(payload)

			// Subsequent decryption with old key MUST fail (verifying data was NOT encrypted under first key)
			await expect(
				provider.decrypt(encrypted, { key: 'first-secret-key-2026' })
			).rejects.toThrow()
		})
	})

	describe('3. Harmonized Strict Plaintext Injection Detection Across WebCrypto & Node', () => {
		const webPass = 'cross-runtime-test-pass-web-2026!'
		const nodePass = 'cross-runtime-test-pass-node-2026!'

		it('both WebCrypto and Node reject unencrypted fields outside fields mode under strict: true', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(webPass)
			const nodeProvider = new CNodeCryptoEncryptionProvider(nodePass)

			const unencryptedRecord = {
				id: 'rec-001',
				balance: 999999
			}

			// WebCrypto must reject unencrypted field
			await expect(
				webProvider.decrypt(unencryptedRecord, { strict: true })
			).rejects.toThrow(/Strict decryption violation: field '(id|balance)' contains unencrypted plaintext/)

			// Node must reject unencrypted field
			expect(() => {
				nodeProvider.decryptSync(unencryptedRecord, { strict: true })
			}).toThrow(/Strict decryption violation: field '(id|balance)' contains unencrypted plaintext/)

			await expect(
				nodeProvider.decrypt(unencryptedRecord, { strict: true })
			).rejects.toThrow(/Strict decryption violation: field '(id|balance)' contains unencrypted plaintext/)
		})

		it('allows expected identifiers via unencryptedFields while strictly rejecting unexpected plaintext data fields', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(webPass)
			const nodeProvider = new CNodeCryptoEncryptionProvider(nodePass)

			// Encrypt with fields: ['salary']
			const rawRecord = {
				id: 'rec-valid-01',
				salary: '150,000 USD'
			}
			const validWebRecord = await webProvider.encrypt(rawRecord, { fields: ['salary'] })
			const validNodeRecord = nodeProvider.encryptSync(rawRecord, { fields: ['salary'] })

			const decryptedWeb = await webProvider.decrypt(validWebRecord, {
				strict: true,
				unencryptedFields: ['id']
			})
			expect(decryptedWeb.id).toBe('rec-valid-01')
			expect(decryptedWeb.salary).toBe('150,000 USD')

			const decryptedNode = nodeProvider.decryptSync(validNodeRecord, {
				strict: true,
				unencryptedFields: ['id']
			})
			expect(decryptedNode.id).toBe('rec-valid-01')
			expect(decryptedNode.salary).toBe('150,000 USD')

			// Attacker injects unauthorized unencrypted field 'bonus'
			const tamperedWebRecord = {
				...validWebRecord,
				bonus: '50,000 USD' // plaintext injection
			}
			const tamperedNodeRecord = {
				...validNodeRecord,
				bonus: '50,000 USD' // plaintext injection
			}

			await expect(
				webProvider.decrypt(tamperedWebRecord, {
					strict: true,
					unencryptedFields: ['id']
				})
			).rejects.toThrow(/Strict decryption violation: field 'bonus' contains unencrypted plaintext/)

			expect(() => {
				nodeProvider.decryptSync(tamperedNodeRecord, {
					strict: true,
					unencryptedFields: ['id']
				})
			}).toThrow(/Strict decryption violation: field 'bonus' contains unencrypted plaintext/)
		})
	})

	describe('4. Factory and RequestProvider Forwarding', () => {
		it('forwards allowInsecureKdf and maxAllowedIterations in createEncryptionProvider', () => {
			const nodeProv = createEncryptionProvider({
				sync: true,
				key: 'test-pass',
				allowInsecureKdf: true,
				maxAllowedIterations: 100_000
			}) as any
			expect(nodeProv.allowInsecureKdf).toBe(true)
			expect(nodeProv.maxAllowedIterations).toBe(100_000)

			const webProv = createEncryptionProvider({
				key: 'test-pass',
				allowInsecureKdf: true,
				maxAllowedIterations: 200_000
			}) as any
			expect(webProv.allowInsecureKdf).toBe(true)
			expect(webProv.maxAllowedIterations).toBe(200_000)
		})

		it('RequestProvider decrypts response under strict: true and detects unencrypted plaintext injection', async () => {
			const reqProvider = new RequestProvider()
			reqProvider.setEncryption({
				enabled: true,
				key: 'request-provider-secret-key-2026',
				strict: true,
				unencryptedFields: ['id']
			})

			const cipher = (reqProvider as any).getCipherProvider((reqProvider as any).encryption)
			const encryptedSsn = await cipher.encrypt('111-22-3333')

			// Server returned response with encrypted field 'ssn' but also unexpected unencrypted field 'leak'
			const mockResponse = { id: 101, ssn: encryptedSsn, leak: 'unencrypted-plaintext-data' }

			await expect(
				(reqProvider as any).decryptPayloadIfNeeded(
					mockResponse,
					reqProvider.encryption,
					false,
					'/test/data',
					'GET',
					false
				)
			).rejects.toThrow(/Strict decryption violation: field 'leak' contains unencrypted plaintext/)
		})
	})
})
