import { describe, it, expect } from 'vitest'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

describe('Built-in Keyring & Multi-Key Rotation Manager (TASK-029-3)', () => {
	const key2025 = 'tenant-secret-passphrase-2025-legacy-key!'
	const key2026 = 'tenant-secret-passphrase-2026-active-key!'
	const key2027 = 'tenant-secret-passphrase-2027-future-key!'

	describe('CWebCryptoEncryptionProvider Keyring Support', () => {
		it('automatically tags outbound envelopes with activeKid and encrypts under keys[activeKid]', async () => {
			const provider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			const payload = await provider.encrypt('confidential-patient-record-123')
			expect(payload.__encrypted).toBe(true)
			expect(payload.kid).toBe('k2026')

			// Decrypts successfully with the same provider
			const decrypted = await provider.decrypt(payload)
			expect(decrypted).toBe('confidential-patient-record-123')

			// Verify it was actually encrypted with key2026, not key2025
			const provider2026Direct = new CWebCryptoEncryptionProvider(key2026)
			const directDecrypted = await provider2026Direct.decrypt(payload)
			expect(directDecrypted).toBe('confidential-patient-record-123')

			const provider2025Direct = new CWebCryptoEncryptionProvider(key2025)
			await expect(provider2025Direct.decrypt(payload)).rejects.toThrow()
		})

		it('seamlessly decrypts historical records encrypted under older keys during key rotation', async () => {
			// Phase 1: In 2025, system encrypted rows with k2025
			const provider2025 = new CWebCryptoEncryptionProvider(undefined, {
				keys: { 'k2025': key2025 },
				activeKid: 'k2025'
			})
			const legacyEnvelope = await provider2025.encrypt('legacy-archive-data-from-2025')
			expect(legacyEnvelope.kid).toBe('k2025')

			// Phase 2: In 2026, key rotated to k2026, but k2025 retained in keyring
			const rotatedProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			const newEnvelope = await rotatedProvider.encrypt('modern-2026-data')
			expect(newEnvelope.kid).toBe('k2026')

			// Batch decryption with mixed legacy and current records
			const mixedBatch = [legacyEnvelope, newEnvelope]
			const decryptedBatch = await rotatedProvider.decrypt(mixedBatch)
			expect(decryptedBatch).toEqual([
				'legacy-archive-data-from-2025',
				'modern-2026-data'
			])
		})

		it('decrypts records with mixed fields encrypted under different keys in the same object', async () => {
			const provider2025 = new CWebCryptoEncryptionProvider(undefined, {
				keys: { 'k2025': key2025 },
				activeKid: 'k2025'
			})
			const provider2026 = new CWebCryptoEncryptionProvider(undefined, {
				keys: { 'k2026': key2026 },
				activeKid: 'k2026'
			})

			// Simulate record with one older encrypted field and one newly encrypted field
			const legacyTaxId = await provider2025.encryptField('TAX-2025-XX', { recordId: 'emp-001', fieldName: 'taxId', kid: 'k2025' })
			const newSalary = await provider2026.encryptField(185000, { recordId: 'emp-001', fieldName: 'salary', kid: 'k2026' })

			const recordWithMixedKids = {
				id: 'emp-001',
				name: 'John Doe',
				taxId: legacyTaxId,
				salary: newSalary
			}

			const keyringProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			const decryptedRecord = await keyringProvider.decrypt(recordWithMixedKids, {
				fields: ['taxId', 'salary']
			})

			expect(decryptedRecord.taxId).toBe('TAX-2025-XX')
			expect(decryptedRecord.salary).toBe(185000)
		})

		it('rejects envelopes carrying an unregistered or forged kid', async () => {
			const keyringProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			// Attacker presents an envelope claiming an untrusted or non-whitelisted kid
			const forgedEnvelope = {
				__encrypted: true,
				ciphertext: 'AAAAAAAAAAAAAAAA',
				iv: 'BBBBBBBBBBBBBBBB',
				alg: 'AES-GCM',
				kid: 'attacker-untrusted-key-id'
			}

			await expect(keyringProvider.decrypt(forgedEnvelope)).rejects.toThrow(
				/Unauthorized key: kid 'attacker-untrusted-key-id' is not in allowedKids/
			)
		})

		it('enforces explicit allowedKids restriction even when key is present in keys dictionary', async () => {
			// Explicitly restrict allowedKids to k2026 only, retiring k2025 from reading
			const strictProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026',
				allowedKids: ['k2026'] // k2025 is deliberately omitted/retired
			})

			const legacyEnvelope = await new CWebCryptoEncryptionProvider(key2025).encrypt('legacy-secret', {
				kid: 'k2025'
			})

			await expect(strictProvider.decrypt(legacyEnvelope)).rejects.toThrow(
				/Unauthorized key: kid 'k2025' is not in allowedKids/
			)
		})

		it('falls back to activeKid or default key when envelope lacks a kid property', async () => {
			const legacyUnTaggedEnvelope = await new CWebCryptoEncryptionProvider(key2026).encrypt('untagged-secret')
			// Ensure envelope does not have a kid tag
			delete (legacyUnTaggedEnvelope as any).kid

			const keyringProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			const decrypted = await keyringProvider.decrypt(legacyUnTaggedEnvelope)
			expect(decrypted).toBe('untagged-secret')
		})

		it('allows dynamic runtime rotation via setActiveKid and setKeyring', async () => {
			const provider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2025'
			})

			const write1 = await provider.encrypt('written-in-2025')
			expect(write1.kid).toBe('k2025')

			// Rotate active kid to k2026 at runtime
			provider.setActiveKid('k2026')
			expect(provider.getActiveKid()).toBe('k2026')

			const write2 = await provider.encrypt('written-in-2026')
			expect(write2.kid).toBe('k2026')

			// Add next year's key to keyring at runtime
			provider.setKeyring({
				'k2025': key2025,
				'k2026': key2026,
				'k2027': key2027
			})
			provider.setActiveKid('k2027')
			expect(provider.getActiveKid()).toBe('k2027')

			const write3 = await provider.encrypt('written-in-2027')
			expect(write3.kid).toBe('k2027')

			// All three decrypt cleanly under the updated keyring
			expect(await provider.decrypt(write1)).toBe('written-in-2025')
			expect(await provider.decrypt(write2)).toBe('written-in-2026')
			expect(await provider.decrypt(write3)).toBe('written-in-2027')
		})

		it('concurrently warms up all keys in the keyring without race conditions', async () => {
			const provider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026,
					'k2027': key2027
				},
				activeKid: 'k2026'
			})

			// Warmup all keys concurrently
			await provider.warmupKey()

			// Encrypt and decrypt under warmed keys in parallel
			const [res1, res2, res3] = await Promise.all([
				provider.encrypt('val1', { key: key2025, kid: 'k2025' }),
				provider.encrypt('val2', { key: key2026, kid: 'k2026' }),
				provider.encrypt('val3', { key: key2027, kid: 'k2027' })
			])

			const [dec1, dec2, dec3] = await Promise.all([
				provider.decrypt(res1),
				provider.decrypt(res2),
				provider.decrypt(res3)
			])

			expect(dec1).toBe('val1')
			expect(dec2).toBe('val2')
			expect(dec3).toBe('val3')
		})
	})

	describe('CNodeCryptoEncryptionProvider Keyring Support', () => {
		it('synchronously encrypts and tags with activeKid and decrypts mixed keys', () => {
			const provider = new CNodeCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			provider.warmupKeySync()

			const legacyEnv = provider.encryptSync('node-sync-legacy', { key: key2025, kid: 'k2025' })
			expect(legacyEnv.kid).toBe('k2025')

			const activeEnv = provider.encryptSync('node-sync-active')
			expect(activeEnv.kid).toBe('k2026')

			// Sync batch decrypt
			const decryptedBatch = provider.decryptSync([legacyEnv, activeEnv])
			expect(decryptedBatch).toEqual(['node-sync-legacy', 'node-sync-active'])
		})

		it('asynchronously encrypts and decrypts with keyring on Node crypto', async () => {
			const provider = new CNodeCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			await provider.warmupKey()

			const legacyEnv = await provider.encrypt('node-async-legacy', { key: key2025, kid: 'k2025' })
			const activeEnv = await provider.encrypt('node-async-active')

			expect(await provider.decrypt(legacyEnv)).toBe('node-async-legacy')
			expect(await provider.decrypt(activeEnv)).toBe('node-async-active')
		})

		it('rejects unknown kid in synchronous mode', () => {
			const provider = new CNodeCryptoEncryptionProvider(undefined, {
				keys: { 'k2026': key2026 },
				activeKid: 'k2026'
			})

			const unknownKidEnv = {
				__encrypted: true,
				ciphertext: 'AAAAAAAAAAAAAAAA',
				iv: 'BBBBBBBBBBBBBBBB',
				alg: 'AES-GCM',
				kid: 'unregistered-rogue-kid'
			}

			expect(() => provider.decryptSync(unknownKidEnv)).toThrow(
				/Unauthorized key: kid 'unregistered-rogue-kid' is not in allowedKids/
			)
		})

		it('provides full cross-provider interoperability between WebCrypto and NodeCrypto with keyrings', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			const nodeProvider = new CNodeCryptoEncryptionProvider(undefined, {
				keys: {
					'k2025': key2025,
					'k2026': key2026
				},
				activeKid: 'k2026'
			})

			// WebCrypto encrypts with activeKid 'k2026'
			const webEncrypted = await webProvider.encrypt({ secret: 'shared-cross-platform-data' })
			expect(webEncrypted.kid).toBe('k2026')

			// NodeCrypto decrypts synchronously and asynchronously
			const nodeDecryptedSync = nodeProvider.decryptSync(webEncrypted)
			expect(nodeDecryptedSync).toEqual({ secret: 'shared-cross-platform-data' })

			const nodeDecryptedAsync = await nodeProvider.decrypt(webEncrypted)
			expect(nodeDecryptedAsync).toEqual({ secret: 'shared-cross-platform-data' })

			// NodeCrypto encrypts with legacy kid 'k2025'
			const nodeLegacyEncrypted = nodeProvider.encryptSync({ legacy: 'cross-legacy' }, {
				key: key2025,
				kid: 'k2025'
			})
			expect(nodeLegacyEncrypted.kid).toBe('k2025')

			// WebCrypto decrypts Node-produced legacy envelope
			const webDecrypted = await webProvider.decrypt(nodeLegacyEncrypted)
			expect(webDecrypted).toEqual({ legacy: 'cross-legacy' })
		})
	})

	describe('CFlatClientDataProvider Integration with Keyrings', () => {
		it('manages transparent key rotation across data rows in CFlatClientDataProvider', async () => {
			// Pre-encrypt a legacy row under k2025
			const provider2025 = new CWebCryptoEncryptionProvider(key2025)
			const legacyEncryptedTaxId = await provider2025.encrypt('TAX-2025-LEGACY', { kid: 'k2025' })

			const clientDataProvider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					keys: {
						'k2025': key2025,
						'k2026': key2026
					},
					activeKid: 'k2026',
					fields: ['taxId'],
					allowUnboundAadFallback: true
				}
			})

			// Data contains:
			// Row 1: already encrypted under older key k2025
			// Row 2: plaintext string that gets encrypted under activeKid k2026 on setData
			const rows = [
				{ id: 'row-1', name: 'Alice (Old Customer)', taxId: legacyEncryptedTaxId },
				{ id: 'row-2', name: 'Bob (New Customer)', taxId: 'TAX-2026-ACTIVE' }
			]

			await clientDataProvider.setData(rows)

			// Inspect in-memory encrypted rows
			const storedRow1 = clientDataProvider.allData[0] as any
			const storedRow2 = clientDataProvider.allData[1] as any

			expect(storedRow1.taxId.kid).toBe('k2025')
			expect(storedRow2.taxId.kid).toBe('k2026')

			// Both rows decrypt seamlessly in page data
			await clientDataProvider.loadPageData()
			const page = clientDataProvider.pageData
			expect(page.length).toBe(2)
			expect(page[0].taxId).toBe('TAX-2025-LEGACY')
			expect(page[1].taxId).toBe('TAX-2026-ACTIVE')
		})
	})
})
