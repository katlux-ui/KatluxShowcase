import { describe, it, expect, vi } from 'vitest'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { getSubtleCrypto } from '../../services/EncryptionProvider/cryptoUtils'
import type { IEncryptedPayload, IRekeyKeypairParams } from '../../services/EncryptionProvider/types'

describe('CKeyManager: Passphrase Re-Keying & Asymmetric Keypair Lifecycle', () => {
	const currentPass = 'correct-horse-battery-staple-1'
	const newPass = 'truly-novel-and-secure-passphrase-2'

	// Helper to generate a test user with RSA and ECDSA keypairs encrypted under old KEK
	async function setupTestUser(iterations = 1000) {
		const subtle = getSubtleCrypto()
		const currentSalt = CKeyManager.toBase64(CKeyManager.randomBytes(16))

		const oldKeys = await CKeyManager.deriveAuthAndEncryptionKeys(currentPass, currentSalt, {
			iterations,
			extractable: false,
			encryptionKeyExtractable: false
		})

		// 1. Generate RSA-OAEP keypair
		const rsaPair = (await subtle.generateKey(
			{
				name: 'RSA-OAEP',
				modulusLength: 2048,
				publicExponent: new Uint8Array([1, 0, 1]),
				hash: 'SHA-256'
			},
			true,
			['encrypt', 'decrypt']
		)) as CryptoKeyPair

		// 2. Generate ECDSA signing keypair
		const ecdsaPair = (await subtle.generateKey(
			{
				name: 'ECDSA',
				namedCurve: 'P-256'
			},
			true,
			['sign', 'verify']
		)) as CryptoKeyPair

		// Export private keys to PKCS#8 format
		const rsaPkcs8 = await subtle.exportKey('pkcs8', rsaPair.privateKey)
		const ecdsaPkcs8 = await subtle.exportKey('pkcs8', ecdsaPair.privateKey)

		// Encrypt under old KEK
		const encryptedPrivateKey = await CKeyManager.encryptPayload(rsaPkcs8, oldKeys.encryptionKey, {
			kid: 'user-rsa-v1'
		})
		const encryptedSigningKey = await CKeyManager.encryptPayload(ecdsaPkcs8, oldKeys.encryptionKey, {
			kid: 'user-ecdsa-v1'
		})

		return {
			currentSalt,
			oldKeys,
			rsaPair,
			ecdsaPair,
			rsaPkcs8,
			ecdsaPkcs8,
			encryptedPrivateKey,
			encryptedSigningKey,
			iterations
		}
	}

	describe('1. rekeyEncryptedPayload', () => {
		it('re-keys an encrypted payload from oldKey to newKey', async () => {
			const oldKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const newKey = await CKeyManager.generateAESKey(256, 'AES-GCM')

			const sampleData = new TextEncoder().encode('confidential-private-key-bytes')
			const originalPayload = await CKeyManager.encryptPayload(sampleData, oldKey, {
				kid: 'initial-key'
			})

			const rekeyed = await CKeyManager.rekeyEncryptedPayload(originalPayload, oldKey, newKey, {
				newKid: 'upgraded-key'
			})

			expect(rekeyed.__encrypted).toBe(true)
			expect(rekeyed.alg).toBe('AES-GCM')
			expect(rekeyed.kid).toBe('upgraded-key')
			expect(rekeyed.iv).not.toEqual(originalPayload.iv)

			// Decrypt with new key succeeds
			const decrypted = await CKeyManager.decryptPayload(rekeyed, newKey)
			expect(new Uint8Array(decrypted)).toEqual(sampleData)

			// Decrypt with old key fails
			await expect(CKeyManager.decryptPayload(rekeyed, oldKey)).rejects.toThrow('ERR_REKEY_DECRYPT_FAILED')
		})

		it('validates payload shape and throws on corrupt or malformed payload', async () => {
			const oldKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const newKey = await CKeyManager.generateAESKey(256, 'AES-GCM')

			await expect(
				CKeyManager.rekeyEncryptedPayload(null as any, oldKey, newKey)
			).rejects.toThrow('Invalid payload shape')

			await expect(
				CKeyManager.rekeyEncryptedPayload({ ciphertext: 'abc' } as any, oldKey, newKey)
			).rejects.toThrow('Invalid payload shape')

			await expect(
				CKeyManager.rekeyEncryptedPayload(
					{ __encrypted: true, ciphertext: 'abc', iv: 'def', alg: 'AES-CBC' } as any,
					oldKey,
					newKey
				)
			).rejects.toThrow("Unsupported algorithm 'AES-CBC'")
		})

		it('throws ERR_REKEY_DECRYPT_FAILED when oldKey cannot authenticate the payload', async () => {
			const key1 = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const wrongKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const newKey = await CKeyManager.generateAESKey(256, 'AES-GCM')

			const payload = await CKeyManager.encryptPayload(new Uint8Array([1, 2, 3, 4]), key1)

			await expect(
				CKeyManager.rekeyEncryptedPayload(payload, wrongKey, newKey)
			).rejects.toThrow('ERR_REKEY_DECRYPT_FAILED')
		})

		it('supports and updates Authenticated Additional Data (AAD)', async () => {
			const oldKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const newKey = await CKeyManager.generateAESKey(256, 'AES-GCM')

			const data = new Uint8Array([10, 20, 30])
			const payload = await CKeyManager.encryptPayload(data, oldKey, {
				aad: 'tenant-100:user-200'
			})

			// Rekey with new AAD
			const rekeyed = await CKeyManager.rekeyEncryptedPayload(payload, oldKey, newKey, {
				aad: 'tenant-100:user-200',
				newAad: 'tenant-100:user-200:v2'
			})

			expect(rekeyed.aad).toBe(true)

			// Decrypt with correct new AAD
			const dec = await CKeyManager.decryptPayload(rekeyed, newKey, {
				aad: 'tenant-100:user-200:v2'
			})
			expect(new Uint8Array(dec)).toEqual(data)

			// Decrypt with old AAD fails
			await expect(
				CKeyManager.decryptPayload(rekeyed, newKey, {
					aad: 'tenant-100:user-200'
				})
			).rejects.toThrow('ERR_REKEY_DECRYPT_FAILED')
		})
	})

	describe('2. rekeyUserKeypair Pipeline', () => {
		it('executes re-key round-trip successfully and fails with old passphrase', async () => {
			const user = await setupTestUser()
			const subtle = getSubtleCrypto()

			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: user.iterations },
				publicKeys: {
					encryption: user.rsaPair.publicKey,
					signing: user.ecdsaPair.publicKey
				}
			})

			expect(result.newSalt).toBeDefined()
			expect(result.newSalt).not.toEqual(user.currentSalt)
			expect(result.newKeys.encryptionKey).toBeDefined()
			expect(result.newKeys.authKey).toBeDefined()

			// Decrypt new payloads with new KEK
			const decryptedRsaPkcs8 = await CKeyManager.decryptPayload(
				result.encryptedPrivateKey,
				result.newKeys.encryptionKey
			)
			const decryptedEcdsaPkcs8 = await CKeyManager.decryptPayload(
				result.encryptedSigningKey,
				result.newKeys.encryptionKey
			)

			expect(new Uint8Array(decryptedRsaPkcs8)).toEqual(new Uint8Array(user.rsaPkcs8))
			expect(new Uint8Array(decryptedEcdsaPkcs8)).toEqual(new Uint8Array(user.ecdsaPkcs8))

			// Attempting re-key with wrong old passphrase fails with ERR_INVALID_CURRENT_PASSPHRASE
			await expect(
				CKeyManager.rekeyUserKeypair({
					encryptedPrivateKey: user.encryptedPrivateKey,
					encryptedSigningKey: user.encryptedSigningKey,
					currentPassphrase: 'wrong-passphrase',
					newPassphrase: newPass,
					currentSalt: user.currentSalt,
					kdfOptions: { iterations: user.iterations }
				})
			).rejects.toThrow('ERR_INVALID_CURRENT_PASSPHRASE')
		})

		it('ensures public key continuity: data encrypted before re-keying decrypts after re-keying', async () => {
			const user = await setupTestUser()
			const subtle = getSubtleCrypto()

			// Encrypt data to original RSA public key BEFORE re-keying
			const confidentialMessage = new TextEncoder().encode('continuity-test-secret-document')
			const cipherMessage = await subtle.encrypt(
				{ name: 'RSA-OAEP' },
				user.rsaPair.publicKey,
				confidentialMessage
			)

			// Record original fingerprints
			const originalRsaFingerprint = await CKeyManager.getKeyFingerprint(user.rsaPair.publicKey)
			const originalEcdsaFingerprint = await CKeyManager.getKeyFingerprint(user.ecdsaPair.publicKey)

			// Re-key the user's keypair
			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: user.iterations },
				publicKeys: {
					encryption: user.rsaPair.publicKey,
					signing: user.ecdsaPair.publicKey
				}
			})

			// Recover RSA private key with new KEK
			const recoveredRsaPkcs8 = await CKeyManager.decryptPayload(
				result.encryptedPrivateKey,
				result.newKeys.encryptionKey
			)
			const recoveredRsaPrivKey = await subtle.importKey(
				'pkcs8',
				recoveredRsaPkcs8,
				{ name: 'RSA-OAEP', hash: 'SHA-256' },
				true,
				['decrypt']
			)

			// Decrypt original cipher message
			const decryptedMessage = await subtle.decrypt(
				{ name: 'RSA-OAEP' },
				recoveredRsaPrivKey,
				cipherMessage
			)
			expect(new Uint8Array(decryptedMessage)).toEqual(confidentialMessage)

			// Recover ECDSA signing key with new KEK
			const recoveredEcdsaPkcs8 = await CKeyManager.decryptPayload(
				result.encryptedSigningKey,
				result.newKeys.encryptionKey
			)
			const recoveredEcdsaPrivKey = await subtle.importKey(
				'pkcs8',
				recoveredEcdsaPkcs8,
				{ name: 'ECDSA', namedCurve: 'P-256' },
				true,
				['sign']
			)

			// Sign new data with recovered private key
			const dataToSign = new TextEncoder().encode('audit-log-verification-entry')
			const signature = await CKeyManager.sign(dataToSign, recoveredEcdsaPrivKey)

			// Verify signature against original public key
			const isSigValid = await CKeyManager.verify(dataToSign, signature, user.ecdsaPair.publicKey)
			expect(isSigValid).toBe(true)

			// Fingerprints remain completely identical
			const newRsaFingerprint = await CKeyManager.getKeyFingerprint(user.rsaPair.publicKey)
			const newEcdsaFingerprint = await CKeyManager.getKeyFingerprint(user.ecdsaPair.publicKey)
			expect(newRsaFingerprint).toBe(originalRsaFingerprint)
			expect(newEcdsaFingerprint).toBe(originalEcdsaFingerprint)
		})

		it('ensures account key continuity: an ADEK wrapped before re-keying unwraps after re-keying', async () => {
			const user = await setupTestUser()
			const subtle = getSubtleCrypto()

			// 1. Generate an ADEK and wrap with user's RSA public key before re-keying
			const adek = await CKeyManager.generateAccountDataKey(256, true)
			const wrappedAdek = await CKeyManager.wrapAccountKeyForUser(adek, user.rsaPair.publicKey)

			// 2. Perform re-keying
			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: user.iterations }
			})

			// 3. Recover RSA private key after re-keying
			const rawPkcs8 = await CKeyManager.decryptPayload(
				result.encryptedPrivateKey,
				result.newKeys.encryptionKey
			)
			const recoveredRsaPrivKey = await subtle.importKey(
				'pkcs8',
				rawPkcs8,
				{ name: 'RSA-OAEP', hash: 'SHA-256' },
				true,
				['decrypt']
			)

			// 4. Unwrap the ADEK using recovered private key
			const unwrappedAdek = await CKeyManager.unwrapAccountKeyForUser(wrappedAdek, recoveredRsaPrivKey)
			expect(unwrappedAdek.algorithm.name).toBe('AES-GCM')

			// Verify ADEK functions properly for data encryption
			const testPlain = new TextEncoder().encode('tenant-record-content')
			const testIv = CKeyManager.randomBytes(12)
			const testCipher = await subtle.encrypt(
				{ name: 'AES-GCM', iv: testIv as BufferSource },
				unwrappedAdek,
				testPlain
			)
			const testDec = await subtle.decrypt(
				{ name: 'AES-GCM', iv: testIv as BufferSource },
				adek,
				testCipher
			)
			expect(new Uint8Array(testDec)).toEqual(testPlain)
		})

		it('guarantees IV freshness: re-keyed payload IVs differ from originals', async () => {
			const user = await setupTestUser()

			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: user.iterations }
			})

			expect(result.encryptedPrivateKey.iv).not.toEqual(user.encryptedPrivateKey.iv)
			expect(result.encryptedSigningKey.iv).not.toEqual(user.encryptedSigningKey.iv)
		})

		it('guarantees memory zeroization via fill(0) on success and failure paths', async () => {
			const user = await setupTestUser()
			const fillSpy = vi.spyOn(Uint8Array.prototype, 'fill')

			try {
				// 1. Success path
				fillSpy.mockClear()
				await CKeyManager.rekeyUserKeypair({
					encryptedPrivateKey: user.encryptedPrivateKey,
					encryptedSigningKey: user.encryptedSigningKey,
					currentPassphrase: currentPass,
					newPassphrase: newPass,
					currentSalt: user.currentSalt,
					kdfOptions: { iterations: user.iterations }
				})
				expect(fillSpy).toHaveBeenCalledWith(0)

				// 2. Failure path: wrong passphrase
				fillSpy.mockClear()
				await expect(
					CKeyManager.rekeyUserKeypair({
						encryptedPrivateKey: user.encryptedPrivateKey,
						encryptedSigningKey: user.encryptedSigningKey,
						currentPassphrase: 'wrong-passphrase',
						newPassphrase: newPass,
						currentSalt: user.currentSalt,
						kdfOptions: { iterations: user.iterations }
					})
				).rejects.toThrow('ERR_INVALID_CURRENT_PASSPHRASE')
				expect(fillSpy).toHaveBeenCalledWith(0)
			} finally {
				fillSpy.mockRestore()
			}
		})

		it('guarantees failure atomicity: wrong passphrase never generates new salt or new keys', async () => {
			const user = await setupTestUser()

			const randomBytesSpy = vi.spyOn(CKeyManager, 'randomBytes')
			const deriveSpy = vi.spyOn(CKeyManager, 'deriveAuthAndEncryptionKeys')

			// Snapshot input copies to verify immutability
			const originalPrivIv = user.encryptedPrivateKey.iv
			const originalPrivCipher = user.encryptedPrivateKey.ciphertext
			const originalSignIv = user.encryptedSigningKey.iv
			const originalSignCipher = user.encryptedSigningKey.ciphertext

			randomBytesSpy.mockClear()
			deriveSpy.mockClear()

			await expect(
				CKeyManager.rekeyUserKeypair({
					encryptedPrivateKey: user.encryptedPrivateKey,
					encryptedSigningKey: user.encryptedSigningKey,
					currentPassphrase: 'wrong-passphrase',
					newPassphrase: newPass,
					currentSalt: user.currentSalt,
					kdfOptions: { iterations: user.iterations }
				})
			).rejects.toThrow('ERR_INVALID_CURRENT_PASSPHRASE')

			// deriveAuthAndEncryptionKeys was called only once for old passphrase
			expect(deriveSpy).toHaveBeenCalledTimes(1)
			expect(deriveSpy).toHaveBeenCalledWith('wrong-passphrase', user.currentSalt, expect.any(Object))

			// randomBytes was NOT called for new salt
			expect(randomBytesSpy).not.toHaveBeenCalled()

			// Input payloads remained completely untouched
			expect(user.encryptedPrivateKey.iv).toBe(originalPrivIv)
			expect(user.encryptedPrivateKey.ciphertext).toBe(originalPrivCipher)
			expect(user.encryptedSigningKey.iv).toBe(originalSignIv)
			expect(user.encryptedSigningKey.ciphertext).toBe(originalSignCipher)

			randomBytesSpy.mockRestore()
			deriveSpy.mockRestore()
		})

		it('supports KDF upgrade during re-keying', async () => {
			const user = await setupTestUser(1000)

			// Re-key with upgraded iteration count (e.g. 5000)
			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: 1000 },
				newKdfOptions: { iterations: 5000 }
			})

			// Deriving with the old iteration count (1000) fails to decrypt
			const keysWithOldIter = await CKeyManager.deriveAuthAndEncryptionKeys(newPass, result.newSalt, {
				iterations: 1000,
				extractable: false,
				encryptionKeyExtractable: false
			})
			await expect(
				CKeyManager.decryptPayload(result.encryptedPrivateKey, keysWithOldIter.encryptionKey)
			).rejects.toThrow('ERR_REKEY_DECRYPT_FAILED')

			// Deriving with the upgraded iteration count (5000) succeeds
			const keysWithUpgradedIter = await CKeyManager.deriveAuthAndEncryptionKeys(newPass, result.newSalt, {
				iterations: 5000,
				extractable: false,
				encryptionKeyExtractable: false
			})
			const decrypted = await CKeyManager.decryptPayload(
				result.encryptedPrivateKey,
				keysWithUpgradedIter.encryptionKey
			)
			expect(new Uint8Array(decrypted)).toEqual(new Uint8Array(user.rsaPkcs8))
		})

		it('enforces non-extractable KEK and propagates authKey extractability from newKdfOptions', async () => {
			const user = await setupTestUser()

			const result = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: user.encryptedPrivateKey,
				encryptedSigningKey: user.encryptedSigningKey,
				currentPassphrase: currentPass,
				newPassphrase: newPass,
				currentSalt: user.currentSalt,
				kdfOptions: { iterations: user.iterations },
				newKdfOptions: { extractable: true } // caller needs authKey extractable for verifier
			})

			// KEK is strictly non-extractable
			expect(result.newKeys.encryptionKey.extractable).toBe(false)
			// authKey extractability follows option
			expect(result.newKeys.authKey.extractable).toBe(true)
		})

		it('throws ERR_REKEY_SAME_PASSPHRASE if newPassphrase matches currentPassphrase', async () => {
			const user = await setupTestUser()

			await expect(
				CKeyManager.rekeyUserKeypair({
					encryptedPrivateKey: user.encryptedPrivateKey,
					encryptedSigningKey: user.encryptedSigningKey,
					currentPassphrase: currentPass,
					newPassphrase: currentPass,
					currentSalt: user.currentSalt
				})
			).rejects.toThrow('ERR_REKEY_SAME_PASSPHRASE')
		})

		it('throws ERR_REKEY_KEYPAIR_MISMATCH when publicKeys do not match private keys', async () => {
			const user1 = await setupTestUser()
			const user2 = await setupTestUser()

			// Passing user2's public keys against user1's private key payloads
			await expect(
				CKeyManager.rekeyUserKeypair({
					encryptedPrivateKey: user1.encryptedPrivateKey,
					encryptedSigningKey: user1.encryptedSigningKey,
					currentPassphrase: currentPass,
					newPassphrase: newPass,
					currentSalt: user1.currentSalt,
					kdfOptions: { iterations: user1.iterations },
					publicKeys: {
						encryption: user2.rsaPair.publicKey,
						signing: user2.ecdsaPair.publicKey
					}
				})
			).rejects.toThrow('ERR_REKEY_KEYPAIR_MISMATCH')
		})
	})
})
