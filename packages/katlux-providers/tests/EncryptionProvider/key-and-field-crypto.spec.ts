import { describe, it, expect } from 'vitest'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CSearchIndex } from '../../services/EncryptionProvider/CSearchIndex'
import { getSubtleCrypto } from '../../services/EncryptionProvider/cryptoUtils'

describe('Cryptographic Key Management & Field Ciphers', () => {
	describe('Feature 1: wrapHMACKeyForUser & unwrapHMACKeyForUser', () => {
		it('wraps and unwraps HMAC CryptoKey using RSA-OAEP key pair with signature verification', async () => {
			const subtle = getSubtleCrypto()
			const hmacKey = await subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				true,
				['sign', 'verify']
			)

			const userKeyPair = await CKeyManager.generateRSAKeyPair(2048)

			const wrappedKeyB64 = await CKeyManager.wrapHMACKeyForUser(hmacKey, userKeyPair.publicKey)
			expect(typeof wrappedKeyB64).toBe('string')
			expect(wrappedKeyB64.length).toBeGreaterThan(0)

			const unwrappedKey = await CKeyManager.unwrapHMACKeyForUser(wrappedKeyB64, userKeyPair.privateKey, 'SHA-256', true)
			expect(unwrappedKey.algorithm.name).toBe('HMAC')
			expect((unwrappedKey.algorithm as any).hash.name).toBe('SHA-256')

			// Verify signatures match across original and restored keys
			const testData = new TextEncoder().encode('deterministic-test-message')
			const sigFromOriginal = await subtle.sign('HMAC', hmacKey, testData)
			const sigFromUnwrapped = await subtle.sign('HMAC', unwrappedKey, testData)

			expect(new Uint8Array(sigFromUnwrapped)).toEqual(new Uint8Array(sigFromOriginal))

			const isValid = await subtle.verify('HMAC', unwrappedKey, sigFromOriginal, testData)
			expect(isValid).toBe(true)
		})

		it('throws if user key is not RSA-OAEP', async () => {
			const subtle = getSubtleCrypto()
			const hmacKey = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify'])
			const ecdsaPair = await CKeyManager.generateECDSAKeyPair('P-256')

			await expect(
				CKeyManager.wrapHMACKeyForUser(hmacKey, ecdsaPair.publicKey)
			).rejects.toThrow(/Unsupported user key algorithm/)

			await expect(
				CKeyManager.unwrapHMACKeyForUser('dummy-wrapped-bytes', ecdsaPair.privateKey)
			).rejects.toThrow(/Unsupported user key algorithm/)
		})
	})

	describe('Feature 2: ECDSA Key Import from PEM', () => {
		it('imports ECDSA public and private keys from PEM format for signing and verification', async () => {
			const originalPair = await CKeyManager.generateECDSAKeyPair('P-256', true)
			const pubPem = await CKeyManager.exportPublicKeyToPEM(originalPair.publicKey)
			const privPem = await CKeyManager.exportPrivateKeyToPEM(originalPair.privateKey)

			expect(pubPem).toContain('-----BEGIN PUBLIC KEY-----')
			expect(privPem).toContain('-----BEGIN PRIVATE KEY-----')

			const importedPub = await CKeyManager.importECDSAPublicKeyFromPEM(pubPem, 'P-256')
			const importedPriv = await CKeyManager.importECDSAPrivateKeyFromPEM(privPem, 'P-256')

			expect(importedPub.algorithm.name).toBe('ECDSA')
			expect(importedPriv.algorithm.name).toBe('ECDSA')

			const payload = { contactId: 'cnt_12345', action: 'transfer_ownership', timestamp: 1690000000 }
			const signature = await CKeyManager.sign(payload, importedPriv)
			expect(typeof signature).toBe('string')

			const isValid = await CKeyManager.verify(payload, signature, importedPub)
			expect(isValid).toBe(true)

			const isInvalid = await CKeyManager.verify({ ...payload, action: 'tampered' }, signature, importedPub)
			expect(isInvalid).toBe(false)
		})

		it('supports algorithm = "ECDSA" in general importPublicKeyFromPEM and importPrivateKeyFromPEM', async () => {
			const originalPair = await CKeyManager.generateECDSAKeyPair('P-256', true)
			const pubPem = await CKeyManager.exportPublicKeyToPEM(originalPair.publicKey)
			const privPem = await CKeyManager.exportPrivateKeyToPEM(originalPair.privateKey)

			const importedPub = await CKeyManager.importPublicKeyFromPEM(pubPem, 'ECDSA', 'P-256')
			const importedPriv = await CKeyManager.importPrivateKeyFromPEM(privPem, 'ECDSA', 'P-256')

			expect(importedPub.algorithm.name).toBe('ECDSA')
			expect(importedPriv.algorithm.name).toBe('ECDSA')

			const sig = await CKeyManager.sign('direct-pem-string-test', importedPriv)
			const valid = await CKeyManager.verify('direct-pem-string-test', sig, importedPub)
			expect(valid).toBe(true)
		})
	})

	describe('Feature 3: encryptField & decryptField with bound AAD', () => {
		it('encrypts and decrypts single scalar fields with contextual AAD binding in CWebCryptoEncryptionProvider', async () => {
			const cipher = new CWebCryptoEncryptionProvider('test-strong-master-key-32bytes!!')

			const envelope = await cipher.encryptField('TR-1234567890', {
				recordId: 'contact_99',
				fieldName: 'tax_number',
				aadFields: { account_id: 'acc_42', version: 3 }
			})

			expect(envelope.__encrypted).toBe(true)
			expect(envelope.ciphertext).toBeDefined()
			expect(envelope.iv).toBeDefined()
			expect(envelope.aad).toBe(true)

			const decrypted = await cipher.decryptField(envelope, {
				recordId: 'contact_99',
				fieldName: 'tax_number',
				aadFields: { account_id: 'acc_42', version: 3 }
			})
			expect(decrypted).toBe('TR-1234567890')
		})

		it('fails decryption when recordId is tampered (child row swap attack)', async () => {
			const cipher = new CWebCryptoEncryptionProvider('test-strong-master-key-32bytes!!')

			const envelope = await cipher.encryptField('secret-ssn', {
				recordId: 'row_1',
				fieldName: 'ssn'
			})

			await expect(
				cipher.decryptField(envelope, {
					recordId: 'row_2', // Tampered!
					fieldName: 'ssn'
				})
			).rejects.toThrow()
		})

		it('fails decryption when sibling aadFields are tampered', async () => {
			const cipher = new CWebCryptoEncryptionProvider('test-strong-master-key-32bytes!!')

			const envelope = await cipher.encryptField('50000.00', {
				recordId: 'price_1',
				fieldName: 'amount',
				aadFields: { currency: 'EUR', active: true }
			})

			await expect(
				cipher.decryptField(envelope, {
					recordId: 'price_1',
					fieldName: 'amount',
					aadFields: { currency: 'USD', active: true } // Tampered currency!
				})
			).rejects.toThrow()
		})

		it('fails decryption when fieldName is mismatched (cross-field swap attack)', async () => {
			const cipher = new CWebCryptoEncryptionProvider('test-strong-master-key-32bytes!!')

			const envelope = await cipher.encryptField('john@example.com', {
				recordId: 'user_1',
				fieldName: 'email'
			})

			await expect(
				cipher.decryptField(envelope, {
					recordId: 'user_1',
					fieldName: 'recovery_email' // Tampered field name!
				})
			).rejects.toThrow()
		})

		it('supports encryptField and decryptField in CNodeCryptoEncryptionProvider synchronously/consistently', async () => {
			const cipher = new CNodeCryptoEncryptionProvider('node-crypto-secret-key-123456789')

			const envelope = await cipher.encryptField('confidential-memo', {
				recordId: 'doc_55',
				fieldName: 'memo',
				aadFields: { category: 'finance' }
			})

			const decrypted = await cipher.decryptField(envelope, {
				recordId: 'doc_55',
				fieldName: 'memo',
				aadFields: { category: 'finance' }
			})
			expect(decrypted).toBe('confidential-memo')
		})
	})

	describe('Feature 4: Standalone computeBlindIndex Utility', () => {
		it('computes deterministic HMAC-SHA256 blind index in CKeyManager with Unicode NFKC normalization and lowercasing', async () => {
			const subtle = getSubtleCrypto()
			const hmacKey = await subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				true,
				['sign']
			)

			const hash1 = await CKeyManager.computeBlindIndex(' ACME Corporation ', hmacKey)
			const hash2 = await CKeyManager.computeBlindIndex('acme corporation', hmacKey)
			const hashDifferent = await CKeyManager.computeBlindIndex('other company', hmacKey)

			expect(hash1).toBe(hash2)
			expect(hash1).not.toBe(hashDifferent)
			expect(hash1).toMatch(/^[0-9a-f]{64}$/)

			expect(await CKeyManager.computeBlindIndex(null, hmacKey)).toBe('')
			expect(await CKeyManager.computeBlindIndex('', hmacKey)).toBe('')
		})

		it('computes blind index via AEncryptionProvider and CSearchIndex using configured key', async () => {
			const hmacSecret = 'dedicated-hmac-secret-key-for-index'
			const cipher = new CWebCryptoEncryptionProvider('data-enc-key', { hmacKey: hmacSecret })
			const searchIndex = new CSearchIndex(hmacSecret, ['name'])

			const cipherHash = await cipher.computeBlindIndex('  Contact Name  ')
			const indexHash = await searchIndex.computeBlindIndex('Contact Name')

			expect(cipherHash).toBe(indexHash)
			expect(cipherHash).toMatch(/^[0-9a-f]{64}$/)
		})
	})
})
