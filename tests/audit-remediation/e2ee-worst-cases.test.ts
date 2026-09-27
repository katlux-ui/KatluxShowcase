import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
	CNodeCryptoEncryptionProvider,
	CWebCryptoEncryptionProvider,
	CKeyManager,
	RequestProvider,
	RequestQueue,
	EQueueStorage,
	fastKeyHash,
	getSafeKeyIdentifier
} from '@katlux/providers'

describe('E2EE SaaS Architecture — Worst Case & Adversarial Scenarios', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		vi.restoreAllMocks()
	})

	describe('WC 1: AAD Tampering and Cross-Record Swapping Attack', () => {
		it('strictly fails decryption in WebCrypto when AAD context does not match', async () => {
			const webCipher = new CWebCryptoEncryptionProvider()
			const secret = 'aad-adversarial-secret-32-chars!'
			const record1 = { id: 'rec-1', ssn: '000-00-0001' }

			// Encrypt record 1 bound to AAD context 'tenant-1:rec-1'
			const envelope1 = await webCipher.encrypt(record1, {
				key: secret,
				aad: 'tenant-1:rec-1'
			})

			// Attacker attempts to swap envelope1 into record 2's slot (aad: 'tenant-1:rec-2')
			await expect(
				webCipher.decrypt(envelope1, {
					key: secret,
					aad: 'tenant-1:rec-2' // Wrong AAD
				})
			).rejects.toThrow()

			// Attacker attempts to decrypt envelope1 without providing AAD
			await expect(
				webCipher.decrypt(envelope1, {
					key: secret
					// omitted aad
				})
			).rejects.toThrow(/Authenticated Additional Data/i)
		})

		it('strictly fails decryption in NodeCrypto when AAD context does not match', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'node-aad-adversarial-key-32chars'
			const record1 = { id: 'rec-100', salary: 150000 }

			const envelope = await nodeCipher.encrypt(record1, {
				key: secret,
				aad: 'tenant-99:rec-100'
			})

			// Attempt decrypt with wrong AAD context
			await expect(
				nodeCipher.decrypt(envelope, {
					key: secret,
					aad: 'tenant-99:rec-999'
				})
			).rejects.toThrow()

			// Attempt sync decrypt with missing AAD
			expect(() => {
				nodeCipher.decryptSync(envelope, {
					key: secret
				})
			}).toThrow(/Authenticated Additional Data/i)
		})
	})

	describe('WC 2: Truncated GCM Auth Tag Injection (32-bit Forgery Resistance)', () => {
		it('strictly rejects truncated 4-byte, 8-byte, and 12-byte tags in CNodeCryptoEncryptionProvider', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'node-auth-tag-adversarial-32char'
			const envelope = await nodeCipher.encrypt({ secret: 'CONFIDENTIAL' }, { key: secret })

			const fullCiphertext = Buffer.from(envelope.ciphertext, 'base64')
			const rawCiphertext = fullCiphertext.subarray(0, fullCiphertext.length - 16)
			const validAuthTag = fullCiphertext.subarray(fullCiphertext.length - 16)

			// Truncate tag to 4 bytes, 8 bytes, and 12 bytes
			for (const tagLen of [4, 8, 12]) {
				const truncatedTag = validAuthTag.subarray(0, tagLen)
				const forgedPayload = {
					...envelope,
					ciphertext: rawCiphertext.toString('base64'),
					tag: truncatedTag.toString('base64')
				}

				expect(() => {
					nodeCipher.decryptSync(forgedPayload, { key: secret })
				}).toThrow(/Authentication tag must be exactly 16 bytes/i)

				await expect(
					nodeCipher.decrypt(forgedPayload, { key: secret })
				).rejects.toThrow(/Authentication tag must be exactly 16 bytes/i)
			}
		})
	})

	describe('WC 3: PBKDF2 Iteration DoS Amplification Attack', () => {
		it('clamps adversarial 10,000,000 iterations to 600,000 maximum to prevent event loop freeze', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'pbkdf2-dos-adversarial-passphrase'

			// Craft an envelope claiming 10,000,000 iterations
			const maliciousEnvelope = {
				__encrypted: true,
				ciphertext: 'SGVsbG8gV29ybGQ=',
				iv: Buffer.alloc(12, 1).toString('base64'),
				alg: 'AES-GCM',
				kdf: 'pbkdf2',
				salt: Buffer.alloc(16, 2).toString('base64'),
				iter: 10_000_000 // 10 million iterations!
			}

			// Calling deriveKeySync with 10M iterations would take > 15 seconds if unclamped.
			// Clamped to 600,000 it executes in reasonable bounds or finishes quickly.
			const start = Date.now()
			try {
				nodeCipher.decryptSync(maliciousEnvelope as any, { key: secret })
			} catch {
				// Expected to fail authentication tag, but iteration clamp prevents hang
			}
			const duration = Date.now() - start

			// If it tried 10M iterations, it would take > 15,000ms. Clamped it finishes under 4000ms.
			expect(duration).toBeLessThan(4000)
		})
	})

	describe('WC 4: Cross-Tenant Key Isolation and Memory Cleansing', () => {
		it('ensures distinct tenant dynamic keys do not collide or bleed across requests', async () => {
			const rp = new RequestProvider()
			const tenantASecret = 'tenant-a-super-secret-key-32chars'
			const tenantBSecret = 'tenant-b-super-secret-key-32chars'

			let currentTenant = 'A'
			rp.setEncryption({
				enabled: true,
				key: () => currentTenant === 'A' ? tenantASecret : tenantBSecret
			})

			const cipherA = (rp as any).getCipherProvider(rp.encryption!)
			const envelopeA = await cipherA.encrypt({ tenant: 'A', data: 'ALPHA' }, {
				key: tenantASecret
			})

			// Now switch tenant
			currentTenant = 'B'
			// Attempt to decrypt Tenant A's envelope with Tenant B's key must fail
			await expect(
				cipherA.decrypt(envelopeA, { key: tenantBSecret })
			).rejects.toThrow()
		})
	})

	describe('WC 5: Tampered Ciphertext in Cache-at-Rest', () => {
		it('strictly rejects tampered ciphertext loaded from cache and does not return corrupt plaintext', async () => {
			const rp = new RequestProvider()
			const secret = 'tampered-cache-secret-32-chars!'
			rp.setEncryption({ enabled: true, key: secret })

			const cipher = (rp as any).getCipherProvider(rp.encryption!)
			const envelope = await cipher.encrypt({ secret: 'GOLD' }, { key: secret })

			// Tamper 1 byte in ciphertext
			const rawBuf = Buffer.from(envelope.ciphertext, 'base64')
			rawBuf[0] ^= 0xff
			const tamperedEnvelope = {
				...envelope,
				ciphertext: rawBuf.toString('base64')
			}

			// Decrypting tampered cache envelope must throw
			await expect(
				cipher.decrypt(tamperedEnvelope, { key: secret })
			).rejects.toThrow()
		})
	})

	describe('WC 6: Safe Key Identifier and Heap Scrubbing', () => {
		it('hashes raw string passphrases to ensure secrets never reside in compound Map keys', () => {
			const rawSecret = 'super-confidential-user-passphrase-to-never-leak-in-map-keys'
			const safeId = getSafeKeyIdentifier(rawSecret)

			expect(safeId).toBeDefined()
			expect(safeId).toContain('h_')
			expect(safeId).not.toContain(rawSecret)
			expect(safeId).not.toContain('super-confidential')

			const hash = fastKeyHash(rawSecret)
			expect(typeof hash).toBe('string')
			expect(hash.length).toBeGreaterThan(0)
			expect(hash).not.toContain(rawSecret)
		})
	})

	describe('WC 7: Massive Unencrypted Array Performance Guard', () => {
		it('evaluates 100,000 unencrypted objects in isDataEncrypted in under 5ms without freezing event loop', () => {
			const rp = new RequestProvider()
			const cipher = new CWebCryptoEncryptionProvider()

			// Generate large array of 100,000 unencrypted objects
			const massiveArray = Array.from({ length: 100_000 }, (_, i) => ({
				id: i,
				name: `Item ${i}`,
				nested: { active: true, value: Math.random() }
			}))

			const start = performance.now()
			const isEnc = (rp as any).isDataEncrypted(cipher, massiveArray)
			const duration = performance.now() - start

			expect(isEnc).toBe(false)
			// Must complete in under 5ms (O(1) first item check instead of O(N) 100k traversal)
			expect(duration).toBeLessThan(5)
		})
	})
})
