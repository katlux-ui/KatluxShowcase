import { describe, it, expect, vi } from 'vitest'
import {
	buildAadString,
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { createAesKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Pluggable Batch Re-Encryption & Key Migration Orchestrator — Primary Key & Abort Options', () => {
	describe('11. BUG-080: buildAadString Primary Key Resolution & Default Resilient Error Handling', () => {
		describe('Primary Key Resolution in buildAadString & reencryptBatch', () => {
			it('resolves uuid, key, numeric zero id, and custom getRowId in buildAadString', () => {
				expect(buildAadString({ uuid: 'u-123' }, 'secret')).toBe('aad:|record:u-123|field:secret')
				expect(buildAadString({ key: 'k-456' }, 'secret')).toBe('aad:|record:k-456|field:secret')
				expect(buildAadString({ id: 0 }, 'secret')).toBe('aad:|record:0|field:secret')
				expect(buildAadString({ id: null, uuid: 'u-fallback' }, 'secret')).toBe('aad:|record:u-fallback|field:secret')

				// Explicit recordId / custom getRowId takes priority over row.id
				const rowWithBoth = { id: 'legacy-id', customPk: 'PK-999' }
				expect(buildAadString(rowWithBoth, 'secret', undefined, undefined, 'PK-999')).toBe('aad:|record:PK-999|field:secret')
				expect(buildAadString(rowWithBoth, 'secret', undefined, undefined, undefined, r => r.customPk)).toBe('aad:|record:PK-999|field:secret')
			})

			it('migrates rows keyed by uuid or key with record-bound AAD and rejects tampered PKs', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

				const uuidRow = {
					uuid: 'UUID-001',
					secret: await providerV1.encryptField('uuid-secret', { recordId: 'UUID-001', fieldName: 'secret' }),
					updatedAt: 1
				}
				const keyRow = {
					key: 'KEY-002',
					secret: await providerV1.encryptField('key-secret', { recordId: 'KEY-002', fieldName: 'secret' }),
					updatedAt: 1
				}

				const result = await reencryptBatch([uuidRow, keyRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})

				expect(result.migratedCount).toBe(2)
				expect(result.failedRows).toHaveLength(0)

				const migUuid = result.rows[0].patch.secret as IEncryptedPayload
				const migKey = result.rows[1].patch.secret as IEncryptedPayload
				expect(migUuid.kid).toBe('v2')
				expect(migUuid.aad).toBe(true)
				expect(migKey.kid).toBe('v2')
				expect(migKey.aad).toBe(true)

				// Positive: decrypts with authentic PKs
				expect(await providerV2.decryptField(migUuid, { recordId: 'UUID-001', fieldName: 'secret' })).toBe('uuid-secret')
				expect(await providerV2.decryptField(migKey, { recordId: 'KEY-002', fieldName: 'secret' })).toBe('key-secret')

				// Negative (anti-tamper): swapped/wrong PK fails authentication tag verification
				await expect(providerV2.decryptField(migUuid, { recordId: 'UUID-WRONG', fieldName: 'secret' })).rejects.toThrow()
				await expect(providerV2.decryptField(migKey, { recordId: 'KEY-WRONG', fieldName: 'secret' })).rejects.toThrow()
			})

			it('uses custom options.getRowId (e.g. code/pk) for AAD binding even when row.id exists and in strict mode', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

				const row = {
					id: 'INTERNAL-ROW-ID',
					code: 'CUST-42',
					secret: await providerV1.encryptField('custom-pk-val', { recordId: 'CUST-42', fieldName: 'secret' }),
					updatedAt: 1
				}

				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					getRowId: r => r.code
				})

				expect(result.migratedCount).toBe(1)
				expect(result.rows[0].id).toBe('CUST-42')
				const migratedEnv = result.rows[0].patch.secret as IEncryptedPayload
				expect(migratedEnv.aad).toBe(true)

				// Positive: authentic custom PK decrypts
				expect(await providerV2.decryptField(migratedEnv, { recordId: 'CUST-42', fieldName: 'secret' })).toBe('custom-pk-val')
				// Negative: row.id does NOT decrypt because AAD is bound to custom getRowId ('CUST-42')
				await expect(providerV2.decryptField(migratedEnv, { recordId: 'INTERNAL-ROW-ID', fieldName: 'secret' })).rejects.toThrow()

				// Strict mode verification on already-migrated row using custom getRowId succeeds without false mismatch
				const alreadyMigratedRow = { ...row, ...result.rows[0].patch }
				const strictVerify = await reencryptBatch([alreadyMigratedRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					getRowId: r => r.code,
					strict: true
				})
				expect(strictVerify.skippedCount).toBe(1)
				expect(strictVerify.failedRows).toHaveLength(0)
			})
		})

		describe('Safe Default Error Handling in reencryptDataset & abortOnError Option', () => {
			it('records corrupted and malformed rows into failedRows without aborting reencryptDataset by default', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
				const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

				const rows = [
					{
						uuid: 'UUID-GOOD-1',
						secret: await providerV1.encryptField('val-1', { recordId: 'UUID-GOOD-1', fieldName: 'secret' }),
						updatedAt: 1
					},
					{
						uuid: 'UUID-CORRUPT-2',
						secret: {
							__encrypted: true,
							ciphertext: 'Y29ycnVwdGVkLWNpcGhlcnRleHQ=',
							iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
							alg: 'AES-GCM',
							kid: 'v1',
							aad: true
						} as IEncryptedPayload,
						updatedAt: 1
					},
					{
						uuid: 'UUID-MALFORMED-3',
						secret: {
							__encrypted: true,
							ciphertext: '!!!not-valid-base64!!!',
							iv: 'bad-iv',
							alg: 'AES-GCM',
							kid: 'v1',
							aad: true
						} as IEncryptedPayload,
						updatedAt: 1
					},
					{
						uuid: 'UUID-GOOD-4',
						secret: await providerV1.encryptField('val-4', { recordId: 'UUID-GOOD-4', fieldName: 'secret' }),
						updatedAt: 1
					}
				]

				const persisted: Record<string, any> = {}
				const progressEvents: any[] = []

				// No onRowError or abortOnError passed: must default to resilient 'record' mode
				await (globalThis as any).allowExpectedWarnings(async () => {
					const summary = await reencryptDataset({
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						batchSize: 2,
						fetchBatch: async (cursor, limit) => {
							const start = cursor === undefined ? 0 : rows.findIndex(r => r.uuid === cursor) + 1
							const slice = rows.slice(start, start + limit)
							const nextCursor = start + limit < rows.length && slice.length > 0
								? slice[slice.length - 1].uuid
								: undefined
							return { rows: slice, nextCursor, totalCount: rows.length }
						},
						updateRow: async (id, patch) => {
							persisted[String(id)] = patch
							return true
						},
						onProgress: p => {
							progressEvents.push(p)
						}
					})

					expect(summary.completed).toBe(true)
					expect(summary.success).toBe(false)
					expect(summary.scannedRows).toBe(4)
					expect(summary.migratedRows).toBe(2)
					expect(summary.skippedRows).toBe(2)
					expect(summary.failedRows).toHaveLength(2)
					expect(summary.failedRows!.map(f => f.id)).toEqual(['UUID-CORRUPT-2', 'UUID-MALFORMED-3'])
					expect(summary.failedRowIds).toEqual(['UUID-CORRUPT-2', 'UUID-MALFORMED-3'])
				})

				// Progress telemetry reflects errors, skipped rows, and failed row identifiers
				expect(progressEvents.length).toBeGreaterThan(0)
				const lastProgress = progressEvents[progressEvents.length - 1]
				expect(lastProgress.failedRows).toBe(2)
				expect(lastProgress.failedRowIds).toEqual(['UUID-CORRUPT-2', 'UUID-MALFORMED-3'])
				expect(lastProgress.skippedRows).toBe(2)
				expect(lastProgress.migratedRows).toBe(2)

				// Good rows were migrated and decrypt cleanly under v2 with their uuid AAD
				expect(persisted['UUID-GOOD-1']).toBeDefined()
				expect(persisted['UUID-GOOD-4']).toBeDefined()
				expect(persisted['UUID-CORRUPT-2']).toBeUndefined()
				expect(persisted['UUID-MALFORMED-3']).toBeUndefined()
				expect(await providerV2.decryptField(persisted['UUID-GOOD-1'].secret, { recordId: 'UUID-GOOD-1', fieldName: 'secret' })).toBe('val-1')
				expect(await providerV2.decryptField(persisted['UUID-GOOD-4'].secret, { recordId: 'UUID-GOOD-4', fieldName: 'secret' })).toBe('val-4')
			})

			it('aborts immediately when abortOnError: true is explicitly passed to reencryptDataset', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()
				const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })

				const rows = [
					await providerV1.encrypt({ id: 1, secret: 'good-1', updatedAt: 1 }, { fields: ['secret'] }),
					{
						id: 2,
						secret: {
							__encrypted: true,
							ciphertext: 'YmFkLWNpcGhlcg==',
							iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
							alg: 'AES-GCM',
							kid: 'v1',
							aad: true
						} as IEncryptedPayload,
						updatedAt: 1
					},
					await providerV1.encrypt({ id: 3, secret: 'good-3', updatedAt: 1 }, { fields: ['secret'] })
				]

				const updateRowSpy = vi.fn().mockResolvedValue(true)

				await expect(
					reencryptDataset({
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						abortOnError: true,
						onRowError: 'record', // abortOnError: true overrides onRowError
						fetchBatch: async () => ({ rows, totalCount: rows.length }),
						updateRow: updateRowSpy
					})
				).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

				expect(updateRowSpy).not.toHaveBeenCalled()
			})

			it('supports abortOnError: false on reencryptBatch to record failures instead of throwing', async () => {
				const keyV1 = await createAesKey()
				const keyV2 = await createAesKey()

				const row = {
					uuid: 'BATCH-BAD-1',
					secret: {
						__encrypted: true,
						ciphertext: 'YmFkLWNpcGhlcg==',
						iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
						alg: 'AES-GCM',
						kid: 'v1',
						aad: true
					} as IEncryptedPayload
				}

				const result = await (globalThis as any).allowExpectedWarnings(() =>
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: keyV1, v2: keyV2 },
						encryptedFields: ['secret'],
						abortOnError: false
					})
				)

				expect(result.migratedCount).toBe(0)
				expect(result.skippedCount).toBe(1)
				expect(result.failedRows).toHaveLength(1)
				expect(result.failedRows[0].id).toBe('BATCH-BAD-1')
			})
		})
	})
})

