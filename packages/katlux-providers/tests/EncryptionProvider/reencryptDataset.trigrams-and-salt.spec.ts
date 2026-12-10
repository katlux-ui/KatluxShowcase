import { describe, it, expect } from 'vitest'
import {
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IBlindIndexKeyring,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { createAesKey, createHmacKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Pluggable Batch Re-Encryption & Key Migration Orchestrator — Trigrams, Salt & Hardened Re-Indexing', () => {
	describe('10. BUG-053 / BUG-067: Trigram Re-indexing, Per-Row Salt & Strict Integrity', () => {
		describe('Scenario 4: Trigram Search Re-Indexing During Blind Index Rotation', () => {
			it('re-indexes trigram substring tokens using active key from blindIndexKeyring', async () => {
				const dataKeyV1 = await createAesKey()
				const dataKeyV2 = await createAesKey()
				const hmacV1 = await createHmacKey()
				const hmacV2 = await createHmacKey()

				const blindKeyring: IBlindIndexKeyring = {
					activeKid: 'bidx-v2',
					keys: {
						'bidx-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' },
						'bidx-v2': { key: hmacV2, status: 'active', algorithm: 'HMAC' }
					}
				}

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row = await providerV1.encrypt(
					{ id: 201, bio: 'Antigravity AI Toolkit', updatedAt: 1 },
					{ fields: ['bio'] }
				)

				// Calculate old trigrams under bidx-v1
				const oldTrigrams = await Promise.all(
					['ant', 'nti', 'tig'].map(tri =>
						CKeyManager.computeBlindIndex(tri, hmacV1, { field: 'bio', type: 'tri' })
					)
				)
				;(row as any).bio_trigrams = oldTrigrams

				// Re-encrypt specifying trigramFields and blindIndex without fields
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['bio'],
					trigramFields: ['bio'],
					blindIndex: {
						keyring: blindKeyring,
						version: 'v2'
					}
				})

				expect(result.migratedCount).toBe(1)
				const patch: any = result.rows[0].patch
				expect(patch.bio_trigrams).toBeDefined()
				expect(Array.isArray(patch.bio_trigrams)).toBe(true)
				expect(patch.bio_trigrams.length).toBeGreaterThan(0)

				// Verify trigrams were generated using active key bidx-v2 (not search-only bidx-v1)
				const expectedToken = await CKeyManager.computeWriteBlindIndex('ant', blindKeyring, {
					field: 'bio',
					type: 'tri'
				})
				expect(patch.bio_trigrams).toContain(expectedToken)
				expect(patch.bio_trigrams).not.toContain(oldTrigrams[0])
			})

			it('supports top-level blindIndexKeyring adapter for trigramFields', async () => {
				const dataKeyV1 = await createAesKey()
				const dataKeyV2 = await createAesKey()
				const hmacV1 = await createHmacKey()
				const hmacV2 = await createHmacKey()

				const blindKeyring: IBlindIndexKeyring = {
					activeKid: 'bidx-v2',
					keys: {
						'bidx-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' },
						'bidx-v2': { key: hmacV2, status: 'active', algorithm: 'HMAC' }
					}
				}

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row = await providerV1.encrypt(
					{ id: 301, description: 'Deep Learning Engineering', updatedAt: 1 },
					{ fields: ['description'] }
				)

				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['description'],
					trigramFields: ['description'],
					blindIndexKeyring: blindKeyring,
					tokenVersion: 'v2'
				})

				expect(result.migratedCount).toBe(1)
				const patch: any = result.rows[0].patch
				expect(patch.description_trigrams).toBeDefined()

				const expectedToken = await CKeyManager.computeWriteBlindIndex('dee', blindKeyring, {
					field: 'description',
					type: 'tri'
				})
				expect(patch.description_trigrams).toContain(expectedToken)
			})

			it('reencryptDataset re-indexes trigrams across paginated batches', async () => {
				const dataKeyV1 = await createAesKey()
				const dataKeyV2 = await createAesKey()
				const hmacV1 = await createHmacKey()
				const hmacV2 = await createHmacKey()

				const blindKeyring: IBlindIndexKeyring = {
					activeKid: 'bidx-v2',
					keys: {
						'bidx-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' },
						'bidx-v2': { key: hmacV2, status: 'active', algorithm: 'HMAC' }
					}
				}

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row1 = await providerV1.encrypt({ id: 'P1', text: 'Quantum Computing', updatedAt: 1 }, { fields: ['text'] })
				const row2 = await providerV1.encrypt({ id: 'P2', text: 'Machine Intelligence', updatedAt: 1 }, { fields: ['text'] })

				const persisted: Record<string, any> = {}
				const summary = await reencryptDataset({
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['text'],
					trigramFields: ['text'],
					blindIndex: {
						keyring: blindKeyring,
						version: 'v2'
					},
					fetchBatch: async () => ({ rows: [row1, row2], totalCount: 2 }),
					updateRow: async (id, patch) => {
						persisted[String(id)] = patch
						return true
					}
				})

				expect(summary.success).toBe(true)
				expect(summary.migratedRows).toBe(2)
				expect(persisted['P1'].text_trigrams).toBeDefined()
				expect(persisted['P2'].text_trigrams).toBeDefined()

				const expectedTokenP1 = await CKeyManager.computeWriteBlindIndex('qua', blindKeyring, {
					field: 'text',
					type: 'tri'
				})
				expect(persisted['P1'].text_trigrams).toContain(expectedTokenP1)
			})
		})

		describe('Scenario 5: Per-Row Salt Generation Option', () => {
			it('generates unique random salt per row when perRowSalt is true', async () => {
				const targetPassphrase = 'per-row-passphrase-2026'
				const keyV1 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })

				const rows = [
					await providerV1.encrypt({ id: 'R1', secret: 'val1', updatedAt: 1 }, { fields: ['secret'] }),
					await providerV1.encrypt({ id: 'R2', secret: 'val2', updatedAt: 1 }, { fields: ['secret'] })
				]

				const result = await reencryptBatch(rows, {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: targetPassphrase },
					encryptedFields: ['secret'],
					perRowSalt: true
				})

				expect(result.migratedCount).toBe(2)
				const saltR1 = (result.rows[0].patch.secret as IEncryptedPayload).salt
				const saltR2 = (result.rows[1].patch.secret as IEncryptedPayload).salt

				expect(saltR1).toBeDefined()
				expect(saltR2).toBeDefined()
				// Salts must be distinct per row
				expect(saltR1).not.toBe(saltR2)

				// Both rows must be decryptable by providerV2
				const providerV2 = new CWebCryptoEncryptionProvider(targetPassphrase, { kid: 'v2' })
				const dec1 = await providerV2.decrypt({ id: 'R1', ...result.rows[0].patch }, { fields: ['secret'] })
				const dec2 = await providerV2.decrypt({ id: 'R2', ...result.rows[1].patch }, { fields: ['secret'] })
				expect(dec1.secret).toBe('val1')
				expect(dec2.secret).toBe('val2')
			}, 30000)
		})

		describe('Scenario 6: BUG-067 Hardened Re-Indexing, Locale Normalization, and Idempotency Integrity', () => {
			it('re-indexes Turkish locale strings (IŞIK) to the exact same blind index token as before key rotation', async () => {
				const dataKeyV1 = await createAesKey()
				const dataKeyV2 = await createAesKey()
				const hmacV1 = await createHmacKey()

				const blindKeyring: IBlindIndexKeyring = {
					activeKid: 'bidx-v1',
					keys: {
						'bidx-v1': { key: hmacV1, status: 'active' }
					}
				}

				// Baseline write-token computed with field+type domain separation and Turkish locale normalization before migration
				const expectedToken = await CKeyManager.computeWriteBlindIndex('IŞIK', blindKeyring, {
					field: 'city',
					type: 'eq',
					locale: 'tr'
				})

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row = await providerV1.encrypt({ id: 'TR-1', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })

				const batchResult = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['city'],
					locale: 'tr',
					blindIndex: {
						fields: ['city'],
						keyring: blindKeyring,
						version: 'v1'
					}
				})

				expect(batchResult.migratedCount).toBe(1)
				const patch = batchResult.rows[0].patch as Record<string, unknown>
				expect(patch.city_bidx).toBe(expectedToken)

				// Explicit legacyUnscopedTokens opt-out preserves unscoped tokens when migrating legacy schemas
				const legacyExpectedToken = await CKeyManager.computeWriteBlindIndex('IŞIK', blindKeyring, { locale: 'tr' })
				const legacyResult = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['city'],
					locale: 'tr',
					blindIndex: {
						fields: ['city'],
						keyring: blindKeyring,
						legacyUnscopedTokens: true,
						version: 'v1'
					}
				})
				expect((legacyResult.rows[0].patch as Record<string, unknown>).city_bidx).toBe(legacyExpectedToken)
			})

			it('adds schema/version metadata and version tags to regenerated blind index tokens', async () => {
				const dataKeyV1 = await createAesKey()
				const dataKeyV2 = await createAesKey()
				const hmacV1 = await createHmacKey()

				const blindKeyring: IBlindIndexKeyring = {
					activeKid: 'bidx-v1',
					keys: {
						'bidx-v1': { key: hmacV1, status: 'active' }
					}
				}

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row = await providerV1.encrypt({ id: 'V-1', name: 'Alice', updatedAt: 1 }, { fields: ['name'] })

				const batchResult = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['name'],
					blindIndex: {
						fields: ['name'],
						keyring: blindKeyring,
						version: 'v2',
						versionTag: true
					}
				})

				expect(batchResult.migratedCount).toBe(1)
				const patch = batchResult.rows[0].patch as Record<string, unknown>
				expect(patch.name_bidx_version).toBe('v2')
				expect(patch.name_bidx).toMatch(/^v2:[0-9a-f]{64}$/)
				expect(batchResult.rows[0].updatedFields).toContain('name_bidx_version')
			})

			it('detects forged kid: targetKid and does not bypass re-encryption under strict: true', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()

				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1' })
				const genuineRow = await providerV1.encrypt({ id: 'FORGE-1', secret: 'confidential', updatedAt: 1 }, { fields: ['secret'] })

				// Forged record: claims kid: 'v2' (targetKid), but is encrypted with keyV1
				const forgedEnvelope: IEncryptedPayload = {
					...(genuineRow.secret as IEncryptedPayload),
					kid: 'v2' // forged targetKid!
				}
				const forgedRow = {
					id: 'FORGE-1',
					secret: forgedEnvelope,
					updatedAt: 1
				}

				// Under strict: true without recoverForgedTargetKid, forged targetKid must fail with ERR_REKEY_INTEGRITY_FAILED
				await expect(
					reencryptBatch([forgedRow], {
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						strict: true
					})
				).rejects.toThrow('ERR_REKEY_INTEGRITY_FAILED')

				// When recoverForgedTargetKid: true is explicitly set, it recovers via keyV1 and migrates to authentic keyV2
				const strictResult = await reencryptBatch([forgedRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					strict: true,
					recoverForgedTargetKid: true
				})

				expect(strictResult.scannedCount).toBe(1)
				expect(strictResult.migratedCount).toBe(1)
				expect(strictResult.skippedCount).toBe(0)
				expect(strictResult.failedRows).toHaveLength(0)

				// Verify migrated payload can actually be decrypted by keyV2
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2' })
				const decrypted = await providerV2.decrypt({ id: 'FORGE-1', ...strictResult.rows[0].patch }, { fields: ['secret'] })
				expect(decrypted.secret).toBe('confidential')
			})

			it('fails and records error when forged kid: targetKid has unrecoverable corrupted ciphertext under strict: true', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()

				// Corrupted envelope claiming targetKid
				const corruptedRow = {
					id: 'CORRUPT-1',
					secret: {
						__encrypted: true,
						ciphertext: CKeyManager.toBase64(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])),
						iv: CKeyManager.toBase64(new Uint8Array(12)),
						kid: 'v2' // claims targetKid
					},
					updatedAt: 1
				}

				// With onRowError: 'record' and strict: true
				await (globalThis as any).allowExpectedWarnings(async () => {
					const result = await reencryptBatch([corruptedRow], {
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						strict: true,
						onRowError: 'record'
					})

					expect(result.failedRows).toHaveLength(1)
					expect((result.failedRows[0].error as any).code).toBe('ERR_REKEY_INTEGRITY_FAILED')
					expect(result.migratedCount).toBe(0)

					// In reencryptDataset, this ensures summary.success is false!
					const summary = await reencryptDataset({
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						strict: true,
						onRowError: 'record',
						fetchBatch: async () => ({ rows: [corruptedRow], totalCount: 1 }),
						updateRow: async () => true
					})

					expect(summary.success).toBe(false)
					expect(summary.failedRows).toHaveLength(1)
				})
			})

			it('safely skips already-migrated genuine records after verifying integrity under strict: true', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()

				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2' })
				const genuineV2Row = await providerV2.encrypt({ id: 'GENUINE-2', secret: 'already-v2', updatedAt: 1 }, { fields: ['secret'] })

				const result = await reencryptBatch([genuineV2Row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					strict: true
				})

				expect(result.migratedCount).toBe(0)
				expect(result.skippedCount).toBe(1)
				expect(result.rows[0].needsUpdate).toBe(false)
				expect(result.rows[0].skippedFields).toContain('secret')
				expect(result.failedRows).toHaveLength(0)
			})
		})
	})
})

