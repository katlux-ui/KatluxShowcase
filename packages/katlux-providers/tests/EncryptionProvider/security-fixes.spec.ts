import { describe, it, expect } from 'vitest'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '../../services/EncryptionProvider/CWebCryptoAESCBCProvider'

describe('Security Fixes: BUG-001 & BUG-003', () => {
	describe('BUG-001: SSR Cross-User Key Confusion Prevention', () => {
		it('ensures distinct resolved passphrases produce distinct keys when keyProvider is a shared function reference', async () => {
			let currentSecret = 'user-a-secret-passphrase'
			const dynamicKeyProvider = () => currentSecret

			// Provider shared across requests (e.g. SSR singleton or route context)
			const provider = new CWebCryptoEncryptionProvider(dynamicKeyProvider)

			// 1. User A encrypts
			const payloadA = await provider.encrypt('Confidential User A Data')
			const decryptedA = await provider.decrypt(payloadA)
			expect(decryptedA).toBe('Confidential User A Data')

			// 2. User B arrives on SSR: same dynamicKeyProvider function reference, but resolves to User B secret
			currentSecret = 'user-b-secret-passphrase'

			// User B should NOT be able to decrypt User A's data with their own secret
			await expect(provider.decrypt(payloadA)).rejects.toThrow()

			// User B encrypts and decrypts their own data properly
			const payloadB = await provider.encrypt('Confidential User B Data')
			const decryptedB = await provider.decrypt(payloadB)
			expect(decryptedB).toBe('Confidential User B Data')
		})

		it('ensures CNodeCryptoEncryptionProvider respects distinct keys under shared function references', () => {
			let currentSecret = 'user-a-node-secret'
			const dynamicKeyProvider = () => currentSecret

			const provider = new CNodeCryptoEncryptionProvider(dynamicKeyProvider)

			const payloadA = provider.encryptSync('Node Confidential A')
			expect(provider.decryptSync(payloadA)).toBe('Node Confidential A')

			// Switch to User B
			currentSecret = 'user-b-node-secret'
			expect(() => provider.decryptSync(payloadA)).toThrow()

			const payloadB = provider.encryptSync('Node Confidential B')
			expect(provider.decryptSync(payloadB)).toBe('Node Confidential B')
		})
	})

	describe('BUG-003: Authenticated Additional Data (AAD) Binding', () => {
		it('rejects decryption when ciphertext is swapped between different fields of a record', async () => {
			const provider = new CWebCryptoEncryptionProvider('tenant-encryption-key-xyz')

			const record = {
				id: 'rec-1001',
				ssn: '123-45-6789',
				notes: 'Regular public comment'
			}

			const encrypted = await provider.encrypt(record, { fields: ['ssn', 'notes'] })
			expect(encrypted.ssn.__encrypted).toBe(true)
			expect(encrypted.notes.__encrypted).toBe(true)

			// Malicious actor swaps the ciphertexts of ssn and notes
			const tampered = {
				id: 'rec-1001',
				ssn: encrypted.notes, // swapped!
				notes: encrypted.ssn  // swapped!
			}

			// Decryption of ssn must fail because AAD was bound to field:notes, not field:ssn
			await expect(
				provider.decrypt(tampered, { fields: ['ssn'] })
			).rejects.toThrow()
		})

		it('rejects decryption when ciphertext is swapped between different records', async () => {
			const provider = new CWebCryptoEncryptionProvider('tenant-encryption-key-xyz')

			const record1 = { id: 'user-001', secretScore: 999 }
			const record2 = { id: 'user-002', secretScore: 100 }

			const enc1 = await provider.encrypt(record1, { fields: ['secretScore'] })
			const enc2 = await provider.encrypt(record2, { fields: ['secretScore'] })

			// Malicious actor swaps user-001's secretScore into user-002
			const tamperedUser2 = {
				id: 'user-002',
				secretScore: enc1.secretScore
			}

			await expect(
				provider.decrypt(tamperedUser2, { fields: ['secretScore'] })
			).rejects.toThrow()
		})

		it('supports backward-compatible fallback for legacy envelopes without field AAD', async () => {
			const provider = new CWebCryptoEncryptionProvider('tenant-encryption-key-xyz')

			// Legacy envelope encrypted directly at value level without field context
			const legacyEnvelope = await provider.encryptValue('Legacy Secret Value')

			const legacyRecord = {
				id: 'legacy-99',
				secretField: legacyEnvelope
			}

			// Default rejects unbound envelope when field AAD is expected; explicit allowUnboundAadFallback permits legacy fallback
			await expect(provider.decrypt(legacyRecord, { fields: ['secretField'] })).rejects.toThrow()
			const decrypted = await provider.decrypt(legacyRecord, { fields: ['secretField'], allowUnboundAadFallback: true })
			expect(decrypted.secretField).toBe('Legacy Secret Value')
		})

		it('supports backward-compatible fallback when error is standard OperationError with non-keyword message (BUG-011)', async () => {
			const provider = new CWebCryptoEncryptionProvider('tenant-encryption-key-xyz')
			const legacyEnvelope = await provider.encryptValue('Legacy Safari Payload')

			const legacyRecord = {
				id: 'legacy-safari-1',
				secretField: legacyEnvelope
			}

			// Mock _unsealPayload once to simulate Safari DOMException with generic message
			const originalUnsealPayload = (provider as any)._unsealPayload.bind(provider)
			let callCount = 0
			;(provider as any)._unsealPayload = async (payload: any, keyMaterial: any, aadBytes: any, options?: any) => {
				callCount++
				if (callCount === 1) {
					// Simulate WebKit / Safari DOMException [OperationError]
					const domErr = new Error('The operation failed for an operation-specific reason')
					domErr.name = 'OperationError'
					throw domErr
				}
				return originalUnsealPayload(payload, keyMaterial, aadBytes, options)
			}

			const decrypted = await provider.decrypt(legacyRecord, { fields: ['secretField'], allowUnboundAadFallback: true })
			expect(decrypted.secretField).toBe('Legacy Safari Payload')
			expect(callCount).toBe(2) // Initial attempt with bound AAD failed with OperationError, fallback succeeded
		})

		it('supports backward-compatible fallback for CNodeCryptoEncryptionProvider (sync and async) (BUG-011)', async () => {
			const nodeProvider = new CNodeCryptoEncryptionProvider('tenant-node-secret-32-chars-long!')

			// Legacy envelope encrypted without field AAD
			const legacyEnvelope = nodeProvider.encryptValueSync('Node Legacy Secret')

			const legacyRecord = {
				id: 'node-legacy-1',
				secretField: legacyEnvelope
			}

			// Default rejects unbound envelope without allowUnboundAadFallback
			expect(() => nodeProvider.decryptSync(legacyRecord, { fields: ['secretField'] })).toThrow()
			await expect(nodeProvider.decrypt(legacyRecord, { fields: ['secretField'] })).rejects.toThrow()

			// Test sync decryptSync with explicit allowUnboundAadFallback: true
			const decryptedSync = nodeProvider.decryptSync(legacyRecord, { fields: ['secretField'], allowUnboundAadFallback: true })
			expect(decryptedSync.secretField).toBe('Node Legacy Secret')

			// Test async decrypt with explicit allowUnboundAadFallback: true
			const decryptedAsync = await nodeProvider.decrypt(legacyRecord, { fields: ['secretField'], allowUnboundAadFallback: true })
			expect(decryptedAsync.secretField).toBe('Node Legacy Secret')
		})
	})

	describe('BUG-012: textDecoder AAD Binding & _cachedHash Invalidation', () => {
		it('handles string, Uint8Array, and ArrayBuffer AAD interchangeably across providers', async () => {
			const aadString = 'tenant-42:doc-99'
			const textEncoder = new TextEncoder()
			const aadUint8 = textEncoder.encode(aadString)
			const aadArrayBuffer = aadUint8.buffer.slice(aadUint8.byteOffset, aadUint8.byteOffset + aadUint8.byteLength)

			const webCrypto = new CWebCryptoEncryptionProvider('shared-passphrase-for-aad-test')
			const cbc = new CWebCryptoAESCBCProvider('shared-passphrase-for-aad-test')
			const nodeCrypto = new CNodeCryptoEncryptionProvider('shared-passphrase-for-aad-test-32b!')

			const record = { id: 'doc-99', content: 'Secret Content' }

			// 1. WebCrypto
			const encStr = await webCrypto.encrypt(record, { fields: ['content'], aad: aadString })
			const decUint8 = await webCrypto.decrypt(encStr, { fields: ['content'], aad: aadUint8 })
			const decBuffer = await webCrypto.decrypt(encStr, { fields: ['content'], aad: aadArrayBuffer })
			expect(decUint8.content).toBe('Secret Content')
			expect(decBuffer.content).toBe('Secret Content')

			// 2. AES-CBC
			const cbcEnc = await cbc.encrypt(record, { fields: ['content'], aad: aadUint8 })
			const cbcDec = await cbc.decrypt(cbcEnc, { fields: ['content'], aad: aadString })
			expect(cbcDec.content).toBe('Secret Content')

			// 3. NodeCrypto
			const nodeEnc = await nodeCrypto.encrypt(record, { fields: ['content'], aad: aadArrayBuffer })
			const nodeDec = await nodeCrypto.decrypt(nodeEnc, { fields: ['content'], aad: aadString })
			expect(nodeDec.content).toBe('Secret Content')
		}, 30000)

		it('invalidates derived key cache when kdfHash changes in CWebCryptoAESCBCProvider', async () => {
			const salt = 'fixed-salt-for-kdf-test-16b'
			const provider256 = new CWebCryptoAESCBCProvider('passphrase-123', {
				kdfSalt: salt,
				kdfHash: 'SHA-256'
			})

			const provider512 = new CWebCryptoAESCBCProvider('passphrase-123', {
				kdfSalt: salt,
				kdfHash: 'SHA-512'
			})

			const originalText = 'Highly confidential report'
			const encrypted256 = await provider256.encryptValue(originalText)

			// Decrypting SHA-256 derived ciphertext with SHA-512 provider must fail (different derived key)
			await expect(provider512.decryptValue(encrypted256)).rejects.toThrow()

			// Switching runtime options on provider256 from SHA-256 to SHA-512 must invalidate cached key
			const encryptedDynamic512 = await provider256.encryptValue(originalText, { kdfHash: 'SHA-512' })
			await expect(provider256.decryptValue(encryptedDynamic512, { kdfHash: 'SHA-256' })).rejects.toThrow()

			// Decrypting with the matching SHA-512 succeeds
			const decryptedSuccess = await provider256.decryptValue(encryptedDynamic512, { kdfHash: 'SHA-512' })
			expect(decryptedSuccess).toBe(originalText)
		}, 15000)
	})
})

