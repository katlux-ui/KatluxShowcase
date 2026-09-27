import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
	CWebCryptoEncryptionProvider,
	CWebCryptoAESCBCProvider,
	CNodeCryptoEncryptionProvider,
	CRSAEncryptionProvider,
	CECDHEncryptionProvider,
	CKeyManager,
	RequestProvider,
	fastKeyHash,
	getSafeKeyIdentifier,
	isDataEncrypted
} from '@katlux/providers'

describe('Encryption Minors (m1–m8) Comprehensive Verification', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	describe('m1: KDF Parameters & Iteration Clamping (CWebCryptoAESCBCProvider)', () => {
		it('clamps PBKDF2 iterations to [1,000, 600,000] and does not emit false legacy warning on encrypt', async () => {
			const cbc = new CWebCryptoAESCBCProvider()
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			// Encrypt with default iterations (310,000)
			const envelope = await cbc.encrypt('secret message', {
				key: 'passphrase-test-key-cbc',
				kdf: 'pbkdf2'
			})

			expect(envelope.__encrypted).toBe(true)
			expect(envelope.iter).toBe(310000)
			// Ensure no false legacy warning was logged during encrypt
			expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('Legacy payload with iter < 100k'))

			// Decrypt works properly
			const decrypted = await cbc.decrypt(envelope, { key: 'passphrase-test-key-cbc' })
			expect(decrypted).toBe('secret message')

			// Worst-case: Adversarial envelope with 10,000,000 iterations is clamped to 600,000 preventing DoS
			const adversarialEnvelope = { ...envelope, iter: 10_000_000 }
			const start = performance.now()
			try {
				await cbc.decrypt(adversarialEnvelope, { key: 'passphrase-test-key-cbc' })
			} catch {
				// Expected HMAC mismatch (since derived key with 600k differs from 310k), but executes quickly without hanging
			}
			const duration = performance.now() - start
			expect(duration).toBeLessThan(3500) // Clamped to 600k, avoids event loop freeze
		})
	})

	describe('m2: Passphrase KDF Guidance & Advisory Warnings', () => {
		it('warns when string passphrase is used with kdf: "hkdf" across providers', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			// 1. CWebCryptoEncryptionProvider
			const web = new CWebCryptoEncryptionProvider()
			await web.encrypt('test', { key: 'my-string-password', kdf: 'hkdf' })
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('HKDF is designed for high-entropy input key material'))

			warnSpy.mockClear()

			// 2. CWebCryptoAESCBCProvider
			const cbc = new CWebCryptoAESCBCProvider()
			await cbc.encrypt('test', { key: 'my-string-password', kdf: 'hkdf' })
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('HKDF is designed for high-entropy input key material'))

			warnSpy.mockClear()

			// 3. CNodeCryptoEncryptionProvider
			const node = new CNodeCryptoEncryptionProvider()
			await node.encrypt('test', { key: 'my-string-password', kdf: 'hkdf' })
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('HKDF is designed for high-entropy input key material'))
		})

		it('does NOT warn when pbkdf2 is used for string passphrase or when raw key is used with kdf: "none"', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const web = new CWebCryptoEncryptionProvider()
			await web.encrypt('test', { key: 'my-string-password', kdf: 'pbkdf2' })
			expect(warnSpy).not.toHaveBeenCalled()

			const rawKey = new Uint8Array(32).fill(0x42)
			await web.encrypt('test', { key: rawKey, kdf: 'none' })
			expect(warnSpy).not.toHaveBeenCalled()
		})
	})

	describe('m3: Asymmetric Hybrid Recipient Confidentiality & Role Key Wrapping', () => {
		it('verifies RSA-OAEP and ECDH hybrid encryption round-trip with recipient keys', async () => {
			// RSA Hybrid
			const rsa = new CRSAEncryptionProvider()
			const rsaKeyPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaEnvelope = await rsa.encrypt({ confidential: 'patient-record-rsa' }, {
				recipientPublicKey: rsaKeyPair.publicKey,
				kid: 'rsa-key-v1'
			})
			expect(rsaEnvelope.__encrypted).toBe(true)
			expect(rsaEnvelope.kid).toBe('rsa-key-v1')
			expect(rsaEnvelope.wrappedKey).toBeDefined()

			const rsaDecrypted = await rsa.decrypt(rsaEnvelope, { recipientPrivateKey: rsaKeyPair.privateKey })
			expect(rsaDecrypted).toEqual({ confidential: 'patient-record-rsa' })

			// ECDH Hybrid
			const ecdh = new CECDHEncryptionProvider()
			const ecdhKeyPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhEnvelope = await ecdh.encrypt({ confidential: 'ledger-tx-ecdh' }, {
				recipientPublicKey: ecdhKeyPair.publicKey,
				kid: 'ecdh-key-v1'
			})
			expect(ecdhEnvelope.__encrypted).toBe(true)
			expect(ecdhEnvelope.kid).toBe('ecdh-key-v1')
			expect(ecdhEnvelope.epk).toBeDefined()

			const ecdhDecrypted = await ecdh.decrypt(ecdhEnvelope, { recipientPrivateKey: ecdhKeyPair.privateKey })
			expect(ecdhDecrypted).toEqual({ confidential: 'ledger-tx-ecdh' })
		})
	})

	describe('m4: Universal Key Identifier (kid) Across All Providers', () => {
		it('preserves kid on encrypted envelopes across all 5 providers via context and constructor options', async () => {
			const kid = 'tenant-key-2026-v1'

			// 1. CWebCryptoEncryptionProvider
			const web = new CWebCryptoEncryptionProvider('secret-web-key-32-chars!', { kid })
			const envWeb = await web.encrypt('data-web')
			expect(envWeb.kid).toBe(kid)

			// 2. CNodeCryptoEncryptionProvider
			const node = new CNodeCryptoEncryptionProvider('secret-node-key-32-chars!', { kid })
			const envNode = await node.encrypt('data-node')
			expect(envNode.kid).toBe(kid)

			// 3. CWebCryptoAESCBCProvider
			const cbc = new CWebCryptoAESCBCProvider('secret-cbc-key-32-chars!', { kid })
			const envCbc = await cbc.encrypt('data-cbc')
			expect(envCbc.kid).toBe(kid)

			// 4. CRSAEncryptionProvider
			const rsa = new CRSAEncryptionProvider()
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const envRsa = await rsa.encrypt('data-rsa', { recipientPublicKey: rsaPair.publicKey, kid })
			expect(envRsa.kid).toBe(kid)

			// 5. CECDHEncryptionProvider
			const ecdh = new CECDHEncryptionProvider()
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const envEcdh = await ecdh.encrypt('data-ecdh', { recipientPublicKey: ecdhPair.publicKey, kid })
			expect(envEcdh.kid).toBe(kid)
		})
	})

	describe('m5: RequestProvider Cipher Lifecycle & WeakMap Synchronization', () => {
		it('properly disposes old ciphers on setEncryption and clearEncryption without leaks', () => {
			const rp = new RequestProvider()

			rp.setEncryption({ enabled: true, key: 'key-1-32-characters-long!!' })
			const cipher1 = (rp as any).getCipherProvider(rp.encryption!)
			const disposeSpy1 = vi.spyOn(cipher1, 'dispose')

			// Re-setting encryption disposes previous cipher
			rp.setEncryption({ enabled: true, key: 'key-2-32-characters-long!!' })
			expect(disposeSpy1).toHaveBeenCalled()

			const cipher2 = (rp as any).getCipherProvider(rp.encryption!)
			const disposeSpy2 = vi.spyOn(cipher2, 'dispose')

			// Calling clearEncryption disposes current cipher and resets state
			rp.clearEncryption()
			expect(disposeSpy2).toHaveBeenCalled()
			expect(rp.encryption).toBeUndefined()
			expect((rp as any)._cachedCipherProvider).toBeUndefined()
		})
	})

	describe('m6: O(1) Fast-Path isDataEncrypted Inspection', () => {
		it('detects encrypted arrays and objects in O(1) time without looping 100k items', async () => {
			const web = new CWebCryptoEncryptionProvider()
			const secret = 'passphrase-for-o1-inspection-32'

			// Large array of 100,000 items
			const largePlaintextArray = Array.from({ length: 100_000 }, (_, i) => ({ id: i, name: `item-${i}` }))

			const startPlain = performance.now()
			const isPlain = isDataEncrypted(web, largePlaintextArray)
			const timePlain = performance.now() - startPlain
			expect(isPlain).toBe(false)
			expect(timePlain).toBeLessThan(15) // Sub-15ms, does not loop 100,000 items

			// Encrypted single envelope
			const envelope = await web.encrypt({ secret: 'data' }, { key: secret })
			const isEnc = isDataEncrypted(web, envelope)
			expect(isEnc).toBe(true)

			// Array of encrypted items
			const arrayWithEncryptedFirst = [envelope, ...largePlaintextArray.slice(1, 100)]
			const isArrEnc = isDataEncrypted(web, arrayWithEncryptedFirst)
			expect(isArrEnc).toBe(true)
		})
	})

	describe('m7: Cache Key Isolation Between Encrypted and Unencrypted States', () => {
		it('generates isolated cache keys preventing unencrypted readers from reading encrypted cache entries', () => {
			const rp = new RequestProvider()
			const url = '/api/resource'

			const unencryptedKey = rp.getUniqueKey(url, { method: 'GET' })
			const encryptedKeyA = rp.getUniqueKey(url, {
				method: 'GET',
				encryption: { enabled: true, key: 'tenant-a-secret-key-32-bytes' }
			})
			const encryptedKeyB = rp.getUniqueKey(url, {
				method: 'GET',
				encryption: { enabled: true, key: 'tenant-b-secret-key-32-bytes' }
			})

			expect(unencryptedKey).not.toContain('enc_')
			expect(encryptedKeyA).toContain('enc_')
			expect(encryptedKeyB).toContain('enc_')
			expect(encryptedKeyA).not.toBe(unencryptedKey)
			expect(encryptedKeyB).not.toBe(encryptedKeyA)
		})
	})

	describe('m8: Passphrase Hashing in In-Memory Map Keys', () => {
		it('hashes raw passphrase strings so plain secrets do not remain as map keys', () => {
			const secretPassphrase = 'super-secret-human-passphrase-not-in-heap-keys'
			const identifier = getSafeKeyIdentifier(secretPassphrase)

			expect(identifier).not.toBe(secretPassphrase)
			expect(identifier).not.toContain('super-secret')
			expect(identifier.startsWith('h_')).toBe(true)

			// Deterministic for same passphrase
			expect(getSafeKeyIdentifier(secretPassphrase)).toBe(identifier)

			// Fast hash output matches prefix
			const hash = fastKeyHash(secretPassphrase)
			expect(identifier).toBe(`h_${hash}`)
		})
	})
})
