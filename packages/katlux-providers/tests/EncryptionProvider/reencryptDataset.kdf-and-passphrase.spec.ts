import { describe, it, expect } from 'vitest'
import {
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { getSubtleCrypto, textEncoder } from '#providers/EncryptionProvider/cryptoUtils'
import { createAesKey, encryptValue } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Pluggable Batch Re-Encryption & Key Migration Orchestrator — KDF, Passphrase & Fallback AAD', () => {
	describe('9. String Passphrase Key Derivation & KDF Metadata Consistency (BUG-027)', () => {
		it('derives source key using PBKDF2 from string passphrase and re-encrypts to string target key', async () => {
			const sourcePassphrase = 'source-master-passphrase-2026'
			const targetPassphrase = 'target-master-passphrase-2027'

			// Encrypt record with source passphrase using default PBKDF2 (310,000 iterations)
			const providerV1 = new CWebCryptoEncryptionProvider(sourcePassphrase, { kid: 'v1' })
			const record = {
				id: 'ROW-SEC-1',
				secret: 'confidential-vault-data'
			}
			const encrypted = await providerV1.encrypt(record, { fields: ['secret'] })

			expect(encrypted.secret.kid).toBe('v1')
			expect(encrypted.secret.kdf?.toLowerCase()).toBe('pbkdf2')
			expect(encrypted.secret.iter).toBe(600_000)
			expect(encrypted.secret.salt).toBeDefined()

			// Re-encrypt passing raw string passphrases in the keyring
			const result = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptBatch([encrypted], {
					targetKid: 'v2',
					keyring: {
						v1: sourcePassphrase,
						v2: targetPassphrase
					},
					encryptedFields: ['secret']
				})
			)

			expect(result.migratedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)

			const reencryptedEnvelope = result.rows[0].patch.secret as IEncryptedPayload
			expect(reencryptedEnvelope.kid).toBe('v2')
			expect(reencryptedEnvelope.kdf).toBe('pbkdf2')
			expect(reencryptedEnvelope.iter).toBe(600_000)
			expect(reencryptedEnvelope.salt).toBeDefined()
			expect(typeof reencryptedEnvelope.salt).toBe('string')

			// Verify target envelope can be successfully decrypted by CWebCryptoEncryptionProvider
			const providerV2 = new CWebCryptoEncryptionProvider(targetPassphrase, { kid: 'v2' })
			const reencryptedRecord = { ...encrypted, ...result.rows[0].patch }
			const decrypted = await providerV2.decrypt(reencryptedRecord, { fields: ['secret'] })
			expect(decrypted.secret).toBe('confidential-vault-data')

			// Verify wrong passphrase fails decryption
			const wrongProvider = new CWebCryptoEncryptionProvider('wrong-passphrase', { kid: 'v2' })
			await expect(wrongProvider.decrypt(reencryptedRecord, { fields: ['secret'] })).rejects.toThrow()
		})

		it('migrates from raw CryptoKey to string passphrase key adding valid KDF metadata', async () => {
			const rawKeyV1 = await createAesKey()
			const targetPassphrase = 'secure-new-passphrase'

			const providerV1 = new CWebCryptoEncryptionProvider(rawKeyV1, { kid: 'v1', kdf: 'none' })
			const record = { id: 'ROW-RAW-1', data: 'plain-to-passphrase-data' }
			const encrypted = await providerV1.encrypt(record, { fields: ['data'] })
			expect(encrypted.data.salt).toBeUndefined()

			const result = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptBatch([encrypted], {
					targetKid: 'v2',
					keyring: {
						v1: rawKeyV1,
						v2: targetPassphrase
					},
					encryptedFields: ['data']
				})
			)

			expect(result.migratedCount).toBe(1)
			const reencEnvelope = result.rows[0].patch.data as IEncryptedPayload
			expect(reencEnvelope.kid).toBe('v2')
			expect(reencEnvelope.kdf).toBe('pbkdf2')
			expect(reencEnvelope.iter).toBe(600_000)
			expect(reencEnvelope.salt).toBeDefined()

			const providerV2 = new CWebCryptoEncryptionProvider(targetPassphrase, { kid: 'v2' })
			const reencRow = { ...encrypted, ...result.rows[0].patch }
			const decrypted = await providerV2.decrypt(reencRow, { fields: ['data'] })
			expect(decrypted.data).toBe('plain-to-passphrase-data')
		})

		it('migrates from string passphrase to raw CryptoKey stripping old KDF/salt metadata', async () => {
			const sourcePassphrase = 'old-passphrase-to-strip'
			const rawKeyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(sourcePassphrase, { kid: 'v1' })
			const record = { id: 'ROW-STRIP-1', note: 'strip-kdf-metadata' }
			const encrypted = await providerV1.encrypt(record, { fields: ['note'] })
			expect(encrypted.note.salt).toBeDefined()

			const result = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptBatch([encrypted], {
					targetKid: 'v2',
					keyring: {
						v1: sourcePassphrase,
						v2: rawKeyV2
					},
					encryptedFields: ['note']
				})
			)

			expect(result.migratedCount).toBe(1)
			const reencEnvelope = result.rows[0].patch.note as IEncryptedPayload
			expect(reencEnvelope.kid).toBe('v2')
			expect(reencEnvelope.salt).toBeUndefined()
			expect(reencEnvelope.kdf).toBeUndefined()
			expect(reencEnvelope.iter).toBeUndefined()

			const providerV2 = new CWebCryptoEncryptionProvider(rawKeyV2, { kid: 'v2', kdf: 'none' })
			const reencRow = { ...encrypted, ...result.rows[0].patch }
			const decrypted = await providerV2.decrypt(reencRow, { fields: ['note'] })
			expect(decrypted.note).toBe('strip-kdf-metadata')
		})

		it('shares target salt and key across dataset migration batches with string target key', async () => {
			const targetPassphrase = 'batch-orchestrator-passphrase'
			const keyV1 = await createAesKey()
			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })

			const rows = [
				await providerV1.encrypt({ id: 'P1', secret: 'val1', updatedAt: 1 }, { fields: ['secret'] }),
				await providerV1.encrypt({ id: 'P2', secret: 'val2', updatedAt: 1 }, { fields: ['secret'] })
			]

			const persisted: Record<string, any> = {}
			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: targetPassphrase },
				encryptedFields: ['secret'],
				fetchBatch: async () => ({ rows, totalCount: rows.length }),
				updateRow: async (id, patch) => {
					persisted[String(id)] = patch
					return true
				}
			})

			expect(summary.success).toBe(true)
			expect(summary.migratedRows).toBe(2)

			// Both rows must share the exact same salt for caching efficiency
			const saltP1 = persisted['P1'].secret.salt
			const saltP2 = persisted['P2'].secret.salt
			expect(saltP1).toBeDefined()
			expect(saltP1).toBe(saltP2)
			expect(persisted['P1'].secret.kdf).toBe('pbkdf2')

			const providerV2 = new CWebCryptoEncryptionProvider(targetPassphrase, { kid: 'v2' })
			const dec1 = await providerV2.decrypt({ id: 'P1', ...persisted['P1'] }, { fields: ['secret'] })
			const dec2 = await providerV2.decrypt({ id: 'P2', ...persisted['P2'] }, { fields: ['secret'] })
			expect(dec1.secret).toBe('val1')
			expect(dec2.secret).toBe('val2')
		})
	})

	describe('10. BUG-053: Default Field AAD Fallback, Legacy Source KDF & Iteration Limits', () => {
		describe('Scenario 1: Default Field AAD Fallback & Legacy Unbound Envelopes', () => {
			it('migrates Katlux field-encrypted row when envelope.aad is omitted and baseAad/aadFields are not passed', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1' })

				// Encrypt record with Katlux field provider: binds AAD aad:|record:ROW-AAD-1|field:secret
				const row = await providerV1.encrypt(
					{ id: 'ROW-AAD-1', secret: 'field-aad-protected', updatedAt: 1 },
					{ fields: ['secret'] }
				)

				// Strip envelope.aad metadata to simulate legacy persisted envelope
				delete (row.secret as any).aad
				expect(row.secret.aad).toBeUndefined()

				// Re-encrypt without passing baseAad or aadFields
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})

				expect(result.migratedCount).toBe(1)
				expect(result.failedRows).toHaveLength(0)

				const reencSecret = result.rows[0].patch.secret as IEncryptedPayload
				expect(reencSecret.kid).toBe('v2')
				expect(reencSecret.aad).toBe(true)

				// Verify new envelope is decryptable by providerV2
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2' })
				const reencRow = { ...row, ...result.rows[0].patch }
				const decrypted = await providerV2.decrypt(reencRow, { fields: ['secret'] })
				expect(decrypted.secret).toBe('field-aad-protected')
			})

			it('decrypts legacy unbound envelopes when allowUnboundAadFallback is enabled and re-encrypts them with canonical AAD binding', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()

				// Raw encrypt value without any AAD binding
				const unboundEnvelope = await encryptValue('legacy-raw-data', keyV1, 'v1')
				delete (unboundEnvelope as any).aad
				expect(unboundEnvelope.aad).toBeUndefined()

				const row = {
					id: 'ROW-UNBOUND-1',
					secret: unboundEnvelope,
					updatedAt: 1
				}

				// Re-encrypt without allowUnboundAadFallback rejects unbound legacy envelope
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret']
					})
				).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

				// Re-encrypt with explicit allowUnboundAadFallback: true decrypts legacy unbound envelope
				// and re-encrypts it WITH canonical field AAD binding (never regenerating an unbound envelope)
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					allowUnboundAadFallback: true
				})

				expect(result.migratedCount).toBe(1)
				expect(result.failedRows).toHaveLength(0)

				const reencSecret = result.rows[0].patch.secret as IEncryptedPayload
				expect(reencSecret.kid).toBe('v2')
				expect(reencSecret.aad).toBe(true)

				// Migrated envelope must decrypt cleanly with canonical field AAD (no fallback needed)
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
				const reencRow = { ...row, ...result.rows[0].patch }
				const decrypted = await providerV2.decrypt(reencRow, { fields: ['secret'], strict: true })
				expect(decrypted.secret).toBe('legacy-raw-data')

				// Migrated envelope must reject unbound raw decryption and tampered record ID
				const subtle = getSubtleCrypto()
				const iv = CKeyManager.fromBase64(reencSecret.iv!)
				const ct = CKeyManager.fromBase64(reencSecret.ciphertext)
				await expect(
					subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, keyV2, ct as BufferSource)
				).rejects.toThrow()
				await expect(
					providerV2.decrypt({ ...reencRow, id: 'ROW-UNBOUND-TAMPERED' }, { fields: ['secret'] })
				).rejects.toThrow()
			})

			it('reencryptDataset successfully migrates dataset with omitted envelope.aad without explicit AAD options', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1' })

				const row1 = await providerV1.encrypt({ id: 'D1', secret: 'data1', updatedAt: 1 }, { fields: ['secret'] })
				const row2 = await providerV1.encrypt({ id: 'D2', secret: 'data2', updatedAt: 1 }, { fields: ['secret'] })
				delete (row1.secret as any).aad
				delete (row2.secret as any).aad

				const persisted: Record<string, any> = {}
				const summary = await reencryptDataset({
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					fetchBatch: async () => ({ rows: [row1, row2], totalCount: 2 }),
					updateRow: async (id, patch) => {
						persisted[String(id)] = patch
						return true
					}
				})

				expect(summary.success).toBe(true)
				expect(summary.migratedRows).toBe(2)
				expect(summary.failedRows).toHaveLength(0)

				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2' })
				const dec1 = await providerV2.decrypt({ id: 'D1', ...persisted['D1'] }, { fields: ['secret'] })
				const dec2 = await providerV2.decrypt({ id: 'D2', ...persisted['D2'] }, { fields: ['secret'] })
				expect(dec1.secret).toBe('data1')
				expect(dec2.secret).toBe('data2')
			})
		})

		describe('Scenario 2: Legacy Source KDF Resolution (Missing kdf/salt to PBKDF2)', () => {
			it('decrypts legacy envelope lacking kdf/salt from string passphrase and upgrades to PBKDF2', async () => {
				const sourcePassphrase = 'legacy-sha256-passphrase'
				const targetPassphrase = 'modern-pbkdf2-passphrase'

				// In legacy Katlux, kdf: 'none' used raw SHA-256 digest of passphrase without salt
				const subtle = getSubtleCrypto()
				const phraseBytes = textEncoder.encode(sourcePassphrase)
				const hash = await subtle.digest('SHA-256', phraseBytes)
				const legacyKey = await subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])

				const providerV1 = new CWebCryptoEncryptionProvider(legacyKey, { kid: 'v1', kdf: 'none' })
				const row = await providerV1.encrypt({ id: 'LEGACY-1', secret: 'legacy-vault-value', updatedAt: 1 }, { fields: ['secret'] })

				// Ensure envelope has no kdf and no salt
				delete (row.secret as any).kdf
				delete (row.secret as any).salt
				delete (row.secret as any).iter
				expect(row.secret.kdf).toBeUndefined()
				expect(row.secret.salt).toBeUndefined()

				// Re-encrypt supplying string passphrases in the keyring
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: {
						v1: sourcePassphrase,
						v2: targetPassphrase
					},
					encryptedFields: ['secret']
				})

				expect(result.migratedCount).toBe(1)
				expect(result.failedRows).toHaveLength(0)

				const reencEnvelope = result.rows[0].patch.secret as IEncryptedPayload
				expect(reencEnvelope.kid).toBe('v2')
				expect(reencEnvelope.kdf).toBe('pbkdf2')
				expect(reencEnvelope.iter).toBe(600_000)
				expect(reencEnvelope.salt).toBeDefined()
				expect(typeof reencEnvelope.salt).toBe('string')

				// Verify modern providerV2 can decrypt the migrated envelope
				const providerV2 = new CWebCryptoEncryptionProvider(targetPassphrase, { kid: 'v2' })
				const reencRow = { ...row, ...result.rows[0].patch }
				const decrypted = await providerV2.decrypt(reencRow, { fields: ['secret'] })
				expect(decrypted.secret).toBe('legacy-vault-value')
			})

			it('rejects legacy envelope without kdf/salt under strict mode unless allowInsecureKdf is true', async () => {
				const sourcePassphrase = 'legacy-passphrase'
				const targetPassphrase = 'target-passphrase'

				const subtle = getSubtleCrypto()
				const phraseBytes = textEncoder.encode(sourcePassphrase)
				const hash = await subtle.digest('SHA-256', phraseBytes)
				const legacyKey = await subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])

				const providerV1 = new CWebCryptoEncryptionProvider(legacyKey, { kid: 'v1', kdf: 'none' })
				const row = await providerV1.encrypt({ id: 'STRICT-1', secret: 'strict-val', updatedAt: 1 }, { fields: ['secret'] })
				delete (row.secret as any).kdf
				delete (row.secret as any).salt

				// 1. In strict mode without allowInsecureKdf: must reject with ERR_INSECURE_KDF
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: sourcePassphrase, v2: targetPassphrase },
						encryptedFields: ['secret'],
						strict: true
					})
				).rejects.toThrow('ERR_INSECURE_KDF')

				// 2. In strict mode with allowInsecureKdf: true: must succeed
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: sourcePassphrase, v2: targetPassphrase },
					encryptedFields: ['secret'],
					strict: true,
					allowInsecureKdf: true
				})
				expect(result.migratedCount).toBe(1)
			})
		})

		describe('Scenario 3: Excessive Iteration Guard (maxAllowedIterations)', () => {
			it('rejects envelope with iter > maxAllowedIterations (default 1,000,000) with ERR_EXCESSIVE_KDF_ITERATIONS', async () => {
				const sourcePassphrase = 'source-pass'
				const targetPassphrase = 'target-pass'

				const row = {
					id: 'ATTACK-1',
					secret: {
						__encrypted: true,
						ciphertext: 'Y2lwaGVydGV4dA==',
						iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
						alg: 'AES-GCM',
						kid: 'v1',
						kdf: 'pbkdf2',
						salt: CKeyManager.toBase64(CKeyManager.randomBytes(16)),
						iter: 1_500_000,
						aad: false
					} as IEncryptedPayload,
					updatedAt: 1
				}

				// Default abort behavior: throws ERR_EXCESSIVE_KDF_ITERATIONS
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: sourcePassphrase, v2: targetPassphrase },
						encryptedFields: ['secret']
					})
				).rejects.toThrow('ERR_EXCESSIVE_KDF_ITERATIONS')

				// Resilient skip/record behavior: populates failedRows
				const result = await (globalThis as any).allowExpectedWarnings(() =>
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: sourcePassphrase, v2: targetPassphrase },
						encryptedFields: ['secret'],
						onRowError: 'record'
					})
				)

				expect(result.migratedCount).toBe(0)
				expect(result.failedRows).toHaveLength(1)
				expect(result.failedRows[0].error).toMatchObject({
					code: 'ERR_EXCESSIVE_KDF_ITERATIONS'
				})
			})

			it('permits 600,000 OWASP iterations by default and enforces explicit lower maxAllowedIterations ceiling', async () => {
				const sourcePassphrase = 'high-iter-pass'
				const targetPassphrase = 'target-pass'

				// Derive key with 400,000 iterations
				const derived = await CKeyManager.deriveKey(sourcePassphrase, {
					kdf: 'pbkdf2',
					iterations: 400_000
				})
				const providerV1 = new CWebCryptoEncryptionProvider(derived.key, { kid: 'v1', kdf: 'none' })
				const row = await providerV1.encrypt({ id: 'HIGH-1', secret: 'high-iter-data', updatedAt: 1 }, { fields: ['secret'] })

				// Stamp 400,000 iterations and salt onto envelope
				row.secret.kdf = 'pbkdf2'
				row.secret.salt = derived.salt
				row.secret.iter = 400_000

				// Explicit lower ceiling (350,000) rejects 400,000 iterations
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: sourcePassphrase, v2: targetPassphrase },
						encryptedFields: ['secret'],
						maxAllowedIterations: 350_000
					})
				).rejects.toThrow('ERR_EXCESSIVE_KDF_ITERATIONS')

				// Default ceiling (1,000,000) permits 400,000 iterations
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: sourcePassphrase, v2: targetPassphrase },
					encryptedFields: ['secret']
				})

				expect(result.migratedCount).toBe(1)
				expect(result.failedRows).toHaveLength(0)
			})
		})
	})
})

