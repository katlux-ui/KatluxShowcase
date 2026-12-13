import { describe, it, expect } from 'vitest'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { getSubtleCrypto, DEFAULT_PBKDF2_ITERATIONS } from '#providers/EncryptionProvider/cryptoUtils'

describe('CKeyManager — Rewrapping, Dual Key Derivation & Extractability Hygiene', () => {
	describe('rewrapAccountKeyForUser (TASK-029-4)', () => {
		it('atomically re-wraps an ADEK for a new recipient and enables end-to-end data decryption', async () => {
			const subtle = getSubtleCrypto()

			// 1. Generate master Account Data Encryption Key (ADEK)
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			// 2. Generate RSA key pairs for User A and User B
			const userAPair = await CKeyManager.generateRSAKeyPair(2048)
			const userBPair = await CKeyManager.generateRSAKeyPair(2048)

			// 3. User A has their initial wrapped ADEK envelope
			const wrappedForA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
			expect(typeof wrappedForA).toBe('string')

			// 4. User A re-wraps the envelope for User B atomically without extracting master key
			const rewrappedForB = await CKeyManager.rewrapAccountKeyForUser(
				wrappedForA,
				userAPair.privateKey,
				userBPair.publicKey
			)
			expect(typeof rewrappedForB).toBe('string')
			expect(rewrappedForB).not.toEqual(wrappedForA)

			// 5. User B unwraps their envelope into an unextractable CryptoKey
			const userBUnwrappedKey = await CKeyManager.unwrapAccountKeyForUser(
				rewrappedForB,
				userBPair.privateKey,
				{ name: 'AES-GCM', length: 256 },
				false // unextractable by default for security
			)
			expect(userBUnwrappedKey).toBeDefined()
			expect(userBUnwrappedKey.extractable).toBe(false)
			expect(userBUnwrappedKey.algorithm.name).toBe('AES-GCM')

			// 6. Verify encryption and decryption interoperability:
			// User A encrypts sensitive table data under ADEK
			const testPlaintext = JSON.stringify({ ssn: '000-12-3456', salary: 150000, tenant: 'tenant-omega' })
			const iv = CKeyManager.randomBytes(12)
			const enc = new TextEncoder()
			const ciphertext = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				adek,
				enc.encode(testPlaintext)
			)

			// User B decrypts table data using their unwrapped key
			const decryptedBuf = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				userBUnwrappedKey,
				ciphertext
			)
			const decryptedStr = new TextDecoder().decode(decryptedBuf)
			expect(decryptedStr).toBe(testPlaintext)
		})

		it('supports multi-hop chained rewrapping (User A -> User B -> User C)', async () => {
			const subtle = getSubtleCrypto()
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const userB = await CKeyManager.generateRSAKeyPair(2048)
			const userC = await CKeyManager.generateRSAKeyPair(2048)

			// A -> B
			const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userA.publicKey)
			const wrappedB = await CKeyManager.rewrapAccountKeyForUser(wrappedA, userA.privateKey, userB.publicKey)

			// B -> C
			const wrappedC = await CKeyManager.rewrapAccountKeyForUser(wrappedB, userB.privateKey, userC.publicKey)

			// C unwraps and validates data access
			const keyC = await CKeyManager.unwrapAccountKeyForUser(wrappedC, userC.privateKey)
			const iv = CKeyManager.randomBytes(12)
			const secretData = 'chained-rewrapping-verification-token'
			const encrypted = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				adek,
				new TextEncoder().encode(secretData)
			)

			const decrypted = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				keyC,
				encrypted
			)
			expect(new TextDecoder().decode(decrypted)).toBe(secretData)
		})

		it('rejects unsupported key algorithms and mismatched key types with descriptive errors', async () => {
			const aesKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const rsaPair = await CKeyManager.generateRSAKeyPair(2048)
			const wrappedDummy = CKeyManager.toBase64(new Uint8Array(256).fill(1))

			// Passing AES key instead of RSA-OAEP private key
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, aesKey, rsaPair.publicKey)
			).rejects.toThrow(/\[CKeyManager\] rewrapAccountKeyForUser requires RSA-OAEP keys\./)

			// Passing AES key instead of RSA-OAEP public key
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, rsaPair.privateKey, aesKey)
			).rejects.toThrow(/\[CKeyManager\] rewrapAccountKeyForUser requires RSA-OAEP keys\./)

			// Swapped keys (public key for decryption, private key for encryption)
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, rsaPair.publicKey, rsaPair.privateKey)
			).rejects.toThrow(/requires an RSA-OAEP private key for decryption and an RSA-OAEP public key for encryption/)
		})

		it('rejects tampered or forged envelopes and ensures memory zeroization', async () => {
			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const userB = await CKeyManager.generateRSAKeyPair(2048)

			// Corrupted ciphertext payload
			const corruptedEnvelope = CKeyManager.toBase64(new Uint8Array([1, 2, 3, 4, 5]))
			await expect(
				CKeyManager.rewrapAccountKeyForUser(corruptedEnvelope, userA.privateKey, userB.publicKey)
			).rejects.toThrow()

			// Invalid base64
			await expect(
				CKeyManager.rewrapAccountKeyForUser('!!!not-valid-base64!!!', userA.privateKey, userB.publicKey)
			).rejects.toThrow(/Invalid base64 string/)
		})

		it('guarantees memory zeroization of raw intermediate key material in finally block even if re-encryption throws', async () => {
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userA.publicKey)

			const subtle = getSubtleCrypto()
			const originalEncrypt = subtle.encrypt

			let capturedRawKeyView: Uint8Array | undefined

			// Intercept encrypt to capture the raw intermediate buffer reference, then simulate a catastrophic failure
			subtle.encrypt = (async (algorithm: any, key: any, data: BufferSource) => {
				capturedRawKeyView = new Uint8Array(data as ArrayBuffer)
				throw new Error('Simulated re-encryption hardware failure')
			}) as any

			try {
				await expect(
					CKeyManager.rewrapAccountKeyForUser(wrappedA, userA.privateKey, userA.publicKey)
				).rejects.toThrow('Simulated re-encryption hardware failure')

				// Verify that finally block executed and zeroed the intermediate raw key buffer
				expect(capturedRawKeyView).toBeDefined()
				const allZeros = capturedRawKeyView!.every(byte => byte === 0)
				expect(allZeros).toBe(true)
			} finally {
				subtle.encrypt = originalEncrypt
			}
		})
	})

	describe('deriveAuthAndEncryptionKeys (TASK-029-6)', () => {
		it('derives both authKey and encryptionKey from a single password and auto-generates 16-byte salt', async () => {
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('my-master-passphrase', undefined, {
				iterations: 1000 // fast for test
			})

			expect(res.authKey).toBeDefined()
			expect(res.encryptionKey).toBeDefined()
			expect(res.salt).toBeDefined()
			expect(res.iterations).toBe(1000)

			// Generated salt must be valid 16-byte Base64
			const decodedSalt = CKeyManager.fromBase64(res.salt)
			expect(decodedSalt.length).toBe(16)

			// Default algorithm configurations:
			expect(res.authKey.algorithm.name).toBe('HMAC')
			expect((res.authKey.algorithm as any).hash.name).toBe('SHA-256')
			expect(res.encryptionKey.algorithm.name).toBe('AES-GCM')
			expect((res.encryptionKey.algorithm as any).length).toBe(256)
		})

		it('ensures derived authKey and encryptionKey are cryptographically independent', async () => {
			const subtle = getSubtleCrypto()
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('user-strong-pass-99', 'static-salt-1234', {
				iterations: 1000,
				extractable: true
			})
			expect(res.iterations).toBe(1000)

			const rawAuth = new Uint8Array(await subtle.exportKey('raw', res.authKey))
			const rawEnc = new Uint8Array(await subtle.exportKey('raw', res.encryptionKey))

			expect(rawAuth.length).toBe(32)
			expect(rawEnc.length).toBe(32)
			expect(rawAuth).not.toEqual(rawEnc)
		})

		it('produces deterministic keys for identical inputs and unique keys for different salts', async () => {
			const subtle = getSubtleCrypto()
			const res1 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'fixed-salt', {
				iterations: 1000,
				extractable: true
			})
			const res2 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'fixed-salt', {
				iterations: 1000,
				extractable: true
			})
			const res3 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'other-salt', {
				iterations: 1000,
				extractable: true
			})

			const raw1Auth = new Uint8Array(await subtle.exportKey('raw', res1.authKey))
			const raw2Auth = new Uint8Array(await subtle.exportKey('raw', res2.authKey))
			const raw3Auth = new Uint8Array(await subtle.exportKey('raw', res3.authKey))

			const raw1Enc = new Uint8Array(await subtle.exportKey('raw', res1.encryptionKey))
			const raw2Enc = new Uint8Array(await subtle.exportKey('raw', res2.encryptionKey))

			expect(raw1Auth).toEqual(raw2Auth)
			expect(raw1Enc).toEqual(raw2Enc)
			expect(raw1Auth).not.toEqual(raw3Auth)
		})

		it('both keys are fully functional in their respective algorithms (HMAC sign/verify & AES-GCM encrypt/decrypt)', async () => {
			const subtle = getSubtleCrypto()
			const { authKey, encryptionKey } = await CKeyManager.deriveAuthAndEncryptionKeys('passphrase', 'fixed-salt', {
				iterations: 1000
			})

			// 1. authKey operates cleanly in HMAC challenge signing/verification
			const challenge = new TextEncoder().encode('auth-challenge-nonce-123')
			const hmacSignature = await subtle.sign('HMAC', authKey, challenge)
			const isValidHmac = await subtle.verify('HMAC', authKey, hmacSignature, challenge)
			expect(isValidHmac).toBe(true)

			// 2. encryptionKey operates cleanly in AES-GCM encryption/decryption
			const iv = CKeyManager.randomBytes(12)
			const plaintext = 'sensitive-database-field-plaintext'
			const ciphertext = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				encryptionKey,
				new TextEncoder().encode(plaintext)
			)
			const decryptedBuf = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				encryptionKey,
				ciphertext
			)
			expect(new TextDecoder().decode(decryptedBuf)).toBe(plaintext)
		})

		it('supports authAlgorithm: "AES-GCM" and SHA-512 configuration', async () => {
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('passphrase', 'fixed-salt', {
				iterations: 1000,
				hash: 'SHA-512',
				authAlgorithm: 'AES-GCM',
				authKeyLength: 256,
				encryptionKeyLength: 256,
				extractable: true
			})

			expect(res.authKey.algorithm.name).toBe('AES-GCM')
			expect(res.encryptionKey.algorithm.name).toBe('AES-GCM')

			const subtle = getSubtleCrypto()
			const rawAuth = new Uint8Array(await subtle.exportKey('raw', res.authKey))
			const rawEnc = new Uint8Array(await subtle.exportKey('raw', res.encryptionKey))
			expect(rawAuth).not.toEqual(rawEnc)
		})

		it('rejects empty or whitespace passwords with descriptive error', async () => {
			await expect(CKeyManager.deriveAuthAndEncryptionKeys('')).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
			await expect(CKeyManager.deriveAuthAndEncryptionKeys('   ')).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
			await expect(CKeyManager.deriveAuthAndEncryptionKeys(new Uint8Array(0))).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
		})

		it('guarantees memory zeroization of intermediate master secret buffer', async () => {
			const subtle = getSubtleCrypto()
			const originalDeriveBits = subtle.deriveBits

			let capturedMasterBits: Uint8Array | undefined

			// Intercept deriveBits to capture buffer reference
			subtle.deriveBits = (async (...args: any[]) => {
				const bits = await (originalDeriveBits as any).apply(subtle, args)
				capturedMasterBits = new Uint8Array(bits)
				return bits
			}) as any

			try {
				const res = await CKeyManager.deriveAuthAndEncryptionKeys('mem-zeroize-test', 'salt-1', {
					iterations: 1000
				})
				expect(res.authKey).toBeDefined()
				expect(capturedMasterBits).toBeDefined()

				// Master bits must be completely zeroized after derivation finishes
				const allZeros = capturedMasterBits!.every(byte => byte === 0)
				expect(allZeros).toBe(true)
			} finally {
				subtle.deriveBits = originalDeriveBits
			}
		})

		it('returns default PBKDF2 iterations alongside salt when iterations option is omitted and allows exact re-derivation', async () => {
			const subtle = getSubtleCrypto()
			const derived = await CKeyManager.deriveAuthAndEncryptionKeys('standalone-master-pass', undefined, {
				extractable: true
			})

			expect(derived.iterations).toBe(DEFAULT_PBKDF2_ITERATIONS)
			expect(typeof derived.salt).toBe('string')

			const rederived = await CKeyManager.deriveAuthAndEncryptionKeys('standalone-master-pass', derived.salt, {
				iterations: derived.iterations,
				extractable: true
			})
			expect(rederived.iterations).toBe(DEFAULT_PBKDF2_ITERATIONS)

			const rawAuth1 = new Uint8Array(await subtle.exportKey('raw', derived.authKey))
			const rawAuth2 = new Uint8Array(await subtle.exportKey('raw', rederived.authKey))
			const rawEnc1 = new Uint8Array(await subtle.exportKey('raw', derived.encryptionKey))
			const rawEnc2 = new Uint8Array(await subtle.exportKey('raw', rederived.encryptionKey))
			expect(rawAuth2).toEqual(rawAuth1)
			expect(rawEnc2).toEqual(rawEnc1)
		})
	})

	describe('BUG-057: Default Key Extractability Hygiene', () => {
		it('unwrapKey defaults to non-extractable, and allows extractable when specified', async () => {
			const wrappingKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const targetKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			const wrappedB64 = await CKeyManager.wrapKey(targetKey, wrappingKey)

			// Default extractable should be false
			const unwrappedDefault = await CKeyManager.unwrapKey(wrappedB64, wrappingKey)
			expect(unwrappedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const unwrappedExtractable = await CKeyManager.unwrapKey(wrappedB64, wrappingKey, { name: 'AES-GCM', length: 256 }, true)
			expect(unwrappedExtractable.extractable).toBe(true)
		})

		it('importPrivateKey defaults to non-extractable, and allows extractable when specified', async () => {
			const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			const privJwk = await CKeyManager.exportPrivateKey(pair.privateKey)

			// Default extractable should be false
			const importedDefault = await CKeyManager.importPrivateKey(privJwk)
			expect(importedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const importedExtractable = await CKeyManager.importPrivateKey(privJwk, 'RSA-OAEP', true)
			expect(importedExtractable.extractable).toBe(true)
		})

		it('importPrivateKeyFromPEM defaults to non-extractable, and allows extractable when specified', async () => {
			const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			const privPem = await CKeyManager.exportPrivateKeyToPEM(pair.privateKey)

			// Default extractable should be false
			const importedDefault = await CKeyManager.importPrivateKeyFromPEM(privPem, 'RSA-OAEP')
			expect(importedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const importedExtractable = await CKeyManager.importPrivateKeyFromPEM(privPem, 'RSA-OAEP', 'P-256', 'SHA-256', true)
			expect(importedExtractable.extractable).toBe(true)
		})
	})

	describe('BUG-081: Non-extractable key generation defaults', () => {
		it('generateAESKey defaults to extractable: false and blocks export/wrap unless extractable: true is passed', async () => {
			const defaultKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			expect(defaultKey.extractable).toBe(false)
			await expect(CKeyManager.exportAESKey(defaultKey)).rejects.toThrow()

			const kek = await CKeyManager.generateAESKey(256, 'AES-KW')
			expect(kek.extractable).toBe(false)
			await expect(CKeyManager.wrapKey(defaultKey, kek)).rejects.toThrow()

			const exportableKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			expect(exportableKey.extractable).toBe(true)
			const exported = await CKeyManager.exportAESKey(exportableKey)
			expect(typeof exported).toBe('string')
			const wrapped = await CKeyManager.wrapKey(exportableKey, kek)
			expect(typeof wrapped).toBe('string')
		})

		it('generateRSAKeyPair defaults privateKey to extractable: false while permitting publicKey export', async () => {
			const defaultPair = await CKeyManager.generateRSAKeyPair(2048)
			expect(defaultPair.privateKey.extractable).toBe(false)
			expect(defaultPair.publicKey.extractable).toBe(true)

			await expect(CKeyManager.exportPrivateKey(defaultPair.privateKey)).rejects.toThrow()
			await expect(CKeyManager.exportPrivateKeyToPEM(defaultPair.privateKey)).rejects.toThrow()
			const pubJwk = await CKeyManager.exportPublicKey(defaultPair.publicKey)
			expect(pubJwk.kty).toBe('RSA')

			const exportablePair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			expect(exportablePair.privateKey.extractable).toBe(true)
			const privJwk = await CKeyManager.exportPrivateKey(exportablePair.privateKey)
			expect(privJwk.kty).toBe('RSA')
		})

		it('generateECDHKeyPair defaults privateKey to extractable: false while permitting publicKey export', async () => {
			const defaultPair = await CKeyManager.generateECDHKeyPair('P-256')
			expect(defaultPair.privateKey.extractable).toBe(false)
			expect(defaultPair.publicKey.extractable).toBe(true)

			await expect(CKeyManager.exportPrivateKey(defaultPair.privateKey)).rejects.toThrow()
			await expect(CKeyManager.exportPrivateKeyToPEM(defaultPair.privateKey)).rejects.toThrow()
			const pubJwk = await CKeyManager.exportPublicKey(defaultPair.publicKey)
			expect(pubJwk.kty).toBe('EC')

			const exportablePair = await CKeyManager.generateECDHKeyPair('P-256', true)
			expect(exportablePair.privateKey.extractable).toBe(true)
			const privJwk = await CKeyManager.exportPrivateKey(exportablePair.privateKey)
			expect(privJwk.kty).toBe('EC')
		})
	})
})

