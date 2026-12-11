import { describe, it, expect, vi } from 'vitest'
import {
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IBlindIndexKeyring,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { createAesKey, createHmacKey, encryptValue } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Pluggable Batch Re-Encryption & Key Migration Orchestrator (TASK-044) — Core & Flow', () => {
	describe('1. Selective Field Processing & reencryptBatch', () => {
		it('selectively re-encrypts fields with deprecated kid while skipping targetKid and plaintext fields', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const row = {
				id: 'ROW-101',
				name: 'Alice Plaintext',
				ssn: await encryptValue('123-45-6789', keyV1, 'v1'),
				salary: await cipherV2.encryptField(95000, { recordId: 'ROW-101', fieldName: 'salary' }), // already on targetKid & AAD-bound!
				updatedAt: 1000
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['ssn', 'salary', 'name'],
				versionField: 'updatedAt',
				allowUnboundAadFallback: true
			})

			expect(result.scannedCount).toBe(1)
			expect(result.migratedCount).toBe(1)
			expect(result.skippedCount).toBe(0)

			const item = result.rows[0]
			expect(item.needsUpdate).toBe(true)
			expect(item.updatedFields).toEqual(['ssn'])
			expect(item.skippedFields).toContain('salary')
			expect(item.skippedFields).toContain('name')
			expect(item.expectedVersion).toBe(1000)

			// SSN envelope was migrated to v2 and upgraded to AAD-bound
			const updatedSsn = item.patch.ssn as IEncryptedPayload
			expect(updatedSsn.kid).toBe('v2')
			expect(updatedSsn.aad).toBe(true)
			expect(updatedSsn.ciphertext).not.toBe(row.ssn.ciphertext)

			// Can decrypt updated SSN with keyV2 in field-bound mode (and unbound decrypt fails)
			const decryptedRow = await cipherV2.decrypt({ ...row, ...item.patch }, { fields: ['ssn'] })
			expect(decryptedRow.ssn).toBe('123-45-6789')
			await expect(cipherV2.decrypt(updatedSsn)).rejects.toThrow()
		})

		it('updates HMAC blind index column alongside re-encrypted envelope', async () => {
			const dataKeyV1 = await createAesKey()
			const dataKeyV2 = await createAesKey()
			const hmacV1 = await createHmacKey()
			const hmacV2 = await createHmacKey()

			const blindKeyring: IBlindIndexKeyring = {
				activeKid: 'hmac-v2',
				keys: {
					'hmac-v2': { key: hmacV2, status: 'active', algorithm: 'HMAC' },
					'hmac-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' }
				}
			}

			const emailOldEnvelope = await encryptValue('alice@example.com', dataKeyV1, 'v1')
			const oldToken = await CKeyManager.computeBlindIndex('alice@example.com', hmacV1, { field: 'email', type: 'eq' })
			const expectedNewToken = await CKeyManager.computeWriteBlindIndex('alice@example.com', blindKeyring, { field: 'email', type: 'eq' })

			const row = {
				id: 1,
				email: emailOldEnvelope,
				email_bidx: oldToken,
				updatedAt: 1
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: dataKeyV1, v2: dataKeyV2 },
				encryptedFields: ['email'],
				allowUnboundAadFallback: true,
				blindIndex: {
					fields: ['email'],
					keyring: blindKeyring,
					version: 'v2'
				}
			})

			expect(result.migratedCount).toBe(1)
			const item = result.rows[0]
			expect(item.patch.email!.kid).toBe('v2')
			expect(item.patch.email_bidx).toBe(expectedNewToken)
			expect(item.patch.email_bidx).not.toBe(oldToken)
		})

		it('throws ERR_REKEY_KEY_MISSING when source key is absent from keyring', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const row = {
				id: 'ERR-1',
				secret: await encryptValue('hidden', keyV1, 'v1')
			}

			// Keyring only has v2, missing v1
			await (globalThis as any).allowExpectedWarnings(async () => {
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v2: keyV2 },
						encryptedFields: ['secret']
					})
				).rejects.toThrow('ERR_REKEY_KEY_MISSING')
			})
		})
	})

	describe('2. Idempotency', () => {
		it('results in 0 row updates and 100% skipped count on an already migrated dataset', async () => {
			const keyV2 = await createAesKey()
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const rows = [
				await cipherV2.encrypt({ id: 1, email: 'a@a.com', updatedAt: 1 }, { fields: ['email'] }),
				await cipherV2.encrypt({ id: 2, email: 'b@b.com', updatedAt: 2 }, { fields: ['email'] }),
				await cipherV2.encrypt({ id: 3, email: 'c@c.com', updatedAt: 3 }, { fields: ['email'] })
			]

			const updateRowSpy = vi.fn().mockResolvedValue(true)

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v2: keyV2 },
				encryptedFields: ['email'],
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor, _limit) => {
					if (cursor === undefined) {
						return { rows, nextCursor: undefined, totalCount: 3 }
					}
					return { rows: [], nextCursor: undefined }
				},
				updateRow: updateRowSpy
			})

			expect(summary.success).toBe(true)
			expect(summary.scannedRows).toBe(3)
			expect(summary.migratedRows).toBe(0)
			expect(summary.skippedRows).toBe(3)
			expect(summary.conflictRows).toBe(0)
			expect(updateRowSpy).not.toHaveBeenCalled()
		})
	})

	describe('3. Concurrency & Optimistic Lock Retries', () => {
		it('re-applies re-encryption on optimistic lock conflict and succeeds against fresh row version', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			let dbRow = {
				id: 'DOC-99',
				notes: await encryptValue('Top Secret Initial', keyV1, 'v1'),
				version: 1
			}

			let updateCallCount = 0

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['notes'],
				versionField: 'version',
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor) => {
					if (cursor === undefined) {
						return { rows: [{ ...dbRow }], nextCursor: undefined, totalCount: 1 }
					}
					return { rows: [] }
				},
				updateRow: async (id, patch, expectedVersion) => {
					updateCallCount++
					if (updateCallCount === 1) {
						// Simulate concurrent user write bumping version from 1 to 2 before migration commit
						dbRow = {
							id: 'DOC-99',
							notes: await encryptValue('Top Secret Modified Concurrently', keyV1, 'v1'),
							version: 2
						}
						// Concurrency failure!
						return false
					}

					// Second attempt against fresh version 2 succeeds!
					expect(expectedVersion).toBe(2)
					dbRow = { ...dbRow, ...patch, version: 3 }
					return true
				},
				refetchRow: async (_id) => {
					return { ...dbRow }
				}
			})

			expect(updateCallCount).toBe(2)
			expect(summary.success).toBe(true)
			expect(summary.migratedRows).toBe(1)
			expect(summary.conflictRows).toBe(0)

			// Decrypt final notes in DB with keyV2 using canonical field AAD binding
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			expect(dbRow.notes.aad).toBe(true)
			const decryptedRow = await cipherV2.decrypt(dbRow, { fields: ['notes'] })
			expect(decryptedRow.notes).toBe('Top Secret Modified Concurrently')
		})

		it('increments conflictRows when retry budget is exhausted', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const row = {
				id: 'LOCKED-1',
				secret: await encryptValue('classified', keyV1, 'v1'),
				updatedAt: 10
			}

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				maxRetries: 2,
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor) => {
					if (cursor === undefined) return { rows: [row], nextCursor: undefined }
					return { rows: [] }
				},
				// Always rejects due to continuous lock conflict
				updateRow: async () => false,
				refetchRow: async () => ({ ...row, updatedAt: Date.now() })
			})

			expect(summary.success).toBe(false)
			expect(summary.conflictRows).toBe(1)
			expect(summary.migratedRows).toBe(0)
		})
	})

	describe('4. Memory Bounded Processing & Pagination', () => {
		it('processes 1,000 mock rows with batchSize: 50 across 20 iterations with flat memory footprint', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const samplePayload = await encryptValue('benchmark data', keyV1, 'v1')

			const TOTAL = 1000
			const BATCH_SIZE = 50
			let batchFetchCount = 0

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['data'],
				batchSize: BATCH_SIZE,
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor, limit) => {
					batchFetchCount++
					const startIndex = cursor !== undefined ? Number(cursor) : 0
					if (startIndex >= TOTAL) {
						return { rows: [], nextCursor: undefined, totalCount: TOTAL }
					}
					const endIndex = Math.min(startIndex + limit, TOTAL)
					const rows = []
					for (let i = startIndex; i < endIndex; i++) {
						rows.push({
							id: i + 1,
							data: { ...samplePayload },
							updatedAt: 1
						})
					}
					const nextCursor = endIndex < TOTAL ? endIndex : undefined
					return { rows, nextCursor, totalCount: TOTAL }
				},
				updateRow: async () => true
			})

			expect(batchFetchCount).toBe(20) // 1000 / 50 = 20 batches
			expect(summary.scannedRows).toBe(TOTAL)
			expect(summary.migratedRows).toBe(TOTAL)
			expect(summary.completed).toBe(true)
		})
	})

	describe('5. Resumption & AbortSignal', () => {
		it('canceling mid-stream via AbortSignal returns lastProcessedCursor and resumes cleanly', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const sample = await encryptValue('test', keyV1, 'v1')

			const TOTAL = 60
			const BATCH_SIZE = 20
			const abortController = new AbortController()

			let iterations = 0

			// 1. Initial run: abort after batch 1
			const summary1 = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['field'],
				batchSize: BATCH_SIZE,
				signal: abortController.signal,
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor, limit) => {
					iterations++
					const start = cursor !== undefined ? Number(cursor) : 0
					const end = Math.min(start + limit, TOTAL)
					const rows = []
					for (let i = start; i < end; i++) {
						rows.push({ id: i + 1, field: { ...sample }, updatedAt: 1 })
					}
					if (iterations === 1) {
						// Trigger abort after first batch
						abortController.abort()
					}
					return { rows, nextCursor: end < TOTAL ? end : undefined, totalCount: TOTAL }
				},
				updateRow: async () => true
			})

			expect(summary1.completed).toBe(false)
			expect(summary1.scannedRows).toBe(20)
			expect(summary1.lastProcessedCursor).toBe(20)

			// 2. Resume run: pass cursor: summary1.lastProcessedCursor
			const summary2 = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['field'],
				batchSize: BATCH_SIZE,
				cursor: summary1.lastProcessedCursor,
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor, limit) => {
					const start = cursor !== undefined ? Number(cursor) : 0
					if (start >= TOTAL) return { rows: [] }
					const end = Math.min(start + limit, TOTAL)
					const rows = []
					for (let i = start; i < end; i++) {
						rows.push({ id: i + 1, field: { ...sample }, updatedAt: 1 })
					}
					return { rows, nextCursor: end < TOTAL ? end : undefined, totalCount: TOTAL }
				},
				updateRow: async () => true
			})

			expect(summary2.completed).toBe(true)
			expect(summary2.scannedRows).toBe(40) // Remaining 40 rows
			expect(summary1.scannedRows + summary2.scannedRows).toBe(TOTAL)
		})
	})

	describe('6. Dry-Run Mode', () => {
		it('dryRun: true generates migration metrics and candidate re-encryption without calling updateRow', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const rows = [
				{ id: 1, email: await encryptValue('a@a.com', keyV1, 'v1'), updatedAt: 1 },
				await cipherV2.encrypt({ id: 2, email: 'b@b.com', updatedAt: 2 }, { fields: ['email'] }),
				{ id: 3, email: await encryptValue('c@c.com', keyV1, 'v1'), updatedAt: 3 }
			]

			const updateRowSpy = vi.fn()

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['email'],
				dryRun: true,
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor) => {
					if (cursor === undefined) return { rows, nextCursor: undefined, totalCount: 3 }
					return { rows: [] }
				},
				updateRow: updateRowSpy
			})

			expect(summary.success).toBe(true)
			expect(summary.scannedRows).toBe(3)
			expect(summary.migratedRows).toBe(2) // Rows 1 and 3 require migration
			expect(summary.skippedRows).toBe(1)  // Row 2 is already v2
			expect(summary.conflictRows).toBe(0)
			expect(summary.completed).toBe(true)
			expect(updateRowSpy).not.toHaveBeenCalled()
		})
	})

	describe('7. Contextual AAD & Flexible Keyring Adapters', () => {
		it('preserves contextual AAD during re-encryption and verifies upon decryption', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const aad = 'aad:tenant:corp|record:REC-42|field:secret'
			const envelopeV1 = await encryptValue('top-secret-val', keyV1, 'v1', aad)

			const row = {
				id: 'REC-42',
				secret: envelopeV1,
				updatedAt: 1
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				buildAad: (r, f) => `aad:tenant:corp|record:${r.id}|field:${f}`
			})

			expect(result.migratedCount).toBe(1)
			const reencrypted = result.rows[0].patch.secret as IEncryptedPayload
			expect(reencrypted.kid).toBe('v2')
			expect(reencrypted.aad).toBe(true)

			// Decrypt verifying contextual AAD
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const decrypted = await cipherV2.decrypt(reencrypted, { aad })
			expect(decrypted).toBe('top-secret-val')

			// Fails decryption if AAD is missing or mismatched (anti-tamper guarantee)
			await expect(cipherV2.decrypt(reencrypted, { aad: 'aad:tampered' })).rejects.toThrow()
		})

		it('supports async key factories and raw binary Uint8Array keys in keyring', async () => {
			const rawKeyV1 = CKeyManager.randomBytes(32)
			const keyV1 = await crypto.subtle.importKey('raw', rawKeyV1 as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const rawKeyV2 = CKeyManager.randomBytes(32) // Passed directly as Uint8Array!

			const envelopeV1 = await encryptValue('flexible-keys-payload', keyV1, 'v1')

			const row = { id: 1, field: envelopeV1 }

			const result = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: {
						v1: async () => keyV1, // Async factory!
						v2: rawKeyV2 // Raw Uint8Array!
					},
					encryptedFields: ['field'],
					allowUnboundAadFallback: true
				})
			)

			expect(result.migratedCount).toBe(1)
			const migratedEnvelope = result.rows[0].patch.field as IEncryptedPayload
			expect(migratedEnvelope.kid).toBe('v2')
			expect(migratedEnvelope.aad).toBe(true)

			// Verify decryption using raw key V2 in field-bound mode
			const importedKeyV2 = await crypto.subtle.importKey('raw', rawKeyV2 as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const cipher = new CWebCryptoEncryptionProvider(importedKeyV2, { kid: 'v2', kdf: 'none' })
			const decrypted = await cipher.decrypt({ ...row, ...result.rows[0].patch }, { fields: ['field'] })
			expect(decrypted.field).toBe('flexible-keys-payload')
		})
	})

	describe('7. Forged targetKid Verification (BUG-117)', () => {
		it('verifies targetKid envelopes by default and fails with ERR_REKEY_INTEGRITY_FAILED on forged targetKid in reencryptDataset', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const genuine = await providerV1.encrypt({ id: 'ROW-FORGED', secret: 'forged-secret', updatedAt: 1 }, { fields: ['secret'] })
			const forgedRow = {
				id: 'ROW-FORGED',
				secret: {
					...(genuine.secret as IEncryptedPayload),
					kid: 'v2' // forged targetKid, actually encrypted with keyV1
				},
				updatedAt: 1
			}

			const updateRowSpy = vi.fn().mockResolvedValue(true)

			const summary = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptDataset({
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					fetchBatch: async (cursor) => cursor === undefined ? { rows: [forgedRow], nextCursor: undefined } : { rows: [], nextCursor: undefined },
					updateRow: updateRowSpy
				})
			)

			expect(summary.success).toBe(false)
			expect(summary.failedRows).toHaveLength(1)
			expect((summary.failedRows![0].error as any).code).toBe('ERR_REKEY_INTEGRITY_FAILED')
			expect(summary.migratedRows).toBe(0)
			expect(updateRowSpy).not.toHaveBeenCalled()
		})

		it('throws ERR_REKEY_INTEGRITY_FAILED by default in reencryptBatch for forged targetKid even when older key is in keyring', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const genuine = await providerV1.encrypt({ id: 'ROW-FORGED-2', secret: 'forged-secret', updatedAt: 1 }, { fields: ['secret'] })
			const forgedRow = {
				id: 'ROW-FORGED-2',
				secret: {
					...(genuine.secret as IEncryptedPayload),
					kid: 'v2'
				},
				updatedAt: 1
			}

			await expect(
				reencryptBatch([forgedRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})
			).rejects.toThrow('ERR_REKEY_INTEGRITY_FAILED')
		})

		it('allows opting out of targetKid verification when verifyTargetKid: false is explicitly set in non-strict mode', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const genuine = await providerV1.encrypt({ id: 'ROW-SKIP', secret: 'forged-secret', updatedAt: 1 }, { fields: ['secret'] })
			const forgedRow = {
				id: 'ROW-SKIP',
				secret: {
					...(genuine.secret as IEncryptedPayload),
					kid: 'v2'
				},
				updatedAt: 1
			}

			const result = await reencryptBatch([forgedRow], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				verifyTargetKid: false
			})

			expect(result.scannedCount).toBe(1)
			expect(result.migratedCount).toBe(0)
			expect(result.skippedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)
		})

		it('recovers and re-encrypts forged targetKid envelope when recoverForgedTargetKid: true is explicitly set', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const genuine = await providerV1.encrypt({ id: 'ROW-RECOVER', secret: 'recovered-secret', updatedAt: 1 }, { fields: ['secret'] })
			const forgedRow = {
				id: 'ROW-RECOVER',
				secret: {
					...(genuine.secret as IEncryptedPayload),
					kid: 'v2'
				},
				updatedAt: 1
			}

			const result = await reencryptBatch([forgedRow], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				recoverForgedTargetKid: true
			})

			expect(result.migratedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const decrypted = await providerV2.decrypt({ id: 'ROW-RECOVER', ...result.rows[0].patch }, { fields: ['secret'] })
			expect(decrypted.secret).toBe('recovered-secret')
		})
	})
})
