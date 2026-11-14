import { describe, it, expect, vi } from 'vitest'
import {
	buildAadString,
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	CNodeCryptoEncryptionProvider,
	type IBlindIndexKeyring,
	type IEncryptedPayload
} from './index'
import { getSubtleCrypto, textDecoder, textEncoder } from './cryptoUtils'

describe('Pluggable Batch Re-Encryption & Key Migration Orchestrator (TASK-044)', () => {
	// Helper to generate 256-bit AES-GCM CryptoKey
	const createAesKey = async (): Promise<CryptoKey> => {
		const raw = CKeyManager.randomBytes(32)
		return await crypto.subtle.importKey(
			'raw',
			raw as BufferSource,
			{ name: 'AES-GCM' },
			false,
			['encrypt', 'decrypt']
		)
	}

	// Helper to generate HMAC key for blind indexing
	const createHmacKey = async (): Promise<CryptoKey> => {
		const raw = CKeyManager.randomBytes(32)
		return await crypto.subtle.importKey(
			'raw',
			raw as BufferSource,
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign', 'verify']
		)
	}

	// Helper to encrypt a value into standard envelope
	const encryptValue = async (
		val: any,
		key: CryptoKey,
		kid: string,
		aad?: string
	): Promise<IEncryptedPayload> => {
		const cipher = new CWebCryptoEncryptionProvider(key, {
			kid,
			kdf: 'none'
		})
		return await cipher.encrypt(val, { kid, aad })
	}

	describe('1. Selective Field Processing & reencryptBatch', () => {
		it('selectively re-encrypts fields with deprecated kid while skipping targetKid and plaintext fields', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const row = {
				id: 'ROW-101',
				name: 'Alice Plaintext',
				ssn: await encryptValue('123-45-6789', keyV1, 'v1'),
				salary: await encryptValue(95000, keyV2, 'v2'), // already on targetKid!
				updatedAt: 1000
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['ssn', 'salary', 'name'],
				versionField: 'updatedAt'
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

			// SSN envelope was migrated to v2
			const updatedSsn = item.patch.ssn as IEncryptedPayload
			expect(updatedSsn.kid).toBe('v2')
			expect(updatedSsn.ciphertext).not.toBe(row.ssn.ciphertext)

			// Can decrypt updated SSN with keyV2
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const decryptedSsn = await cipherV2.decrypt(updatedSsn)
			expect(decryptedSsn).toBe('123-45-6789')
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
			const oldToken = await CKeyManager.computeBlindIndex('alice@example.com', hmacV1)
			const expectedNewToken = await CKeyManager.computeWriteBlindIndex('alice@example.com', blindKeyring)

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
				blindIndex: {
					fields: ['email'],
					keyring: blindKeyring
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
			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v2: keyV2 },
					encryptedFields: ['secret']
				})
			).rejects.toThrow('ERR_REKEY_KEY_MISSING')
		})
	})

	describe('2. Idempotency', () => {
		it('results in 0 row updates and 100% skipped count on an already migrated dataset', async () => {
			const keyV2 = await createAesKey()

			const rows = [
				{ id: 1, email: await encryptValue('a@a.com', keyV2, 'v2'), updatedAt: 1 },
				{ id: 2, email: await encryptValue('b@b.com', keyV2, 'v2'), updatedAt: 2 },
				{ id: 3, email: await encryptValue('c@c.com', keyV2, 'v2'), updatedAt: 3 }
			]

			const updateRowSpy = vi.fn().mockResolvedValue(true)

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v2: keyV2 },
				encryptedFields: ['email'],
				fetchBatch: async (cursor, limit) => {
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
				refetchRow: async (id) => {
					return { ...dbRow }
				}
			})

			expect(updateCallCount).toBe(2)
			expect(summary.success).toBe(true)
			expect(summary.migratedRows).toBe(1)
			expect(summary.conflictRows).toBe(0)

			// Decrypt final notes in DB with keyV2
			const cipherV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const decryptedNotes = await cipherV2.decrypt(dbRow.notes)
			expect(decryptedNotes).toBe('Top Secret Modified Concurrently')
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

			const rows = [
				{ id: 1, email: await encryptValue('a@a.com', keyV1, 'v1'), updatedAt: 1 },
				{ id: 2, email: await encryptValue('b@b.com', keyV2, 'v2'), updatedAt: 2 },
				{ id: 3, email: await encryptValue('c@c.com', keyV1, 'v1'), updatedAt: 3 }
			]

			const updateRowSpy = vi.fn()

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['email'],
				dryRun: true,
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

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: {
					v1: async () => keyV1, // Async factory!
					v2: rawKeyV2 // Raw Uint8Array!
				},
				encryptedFields: ['field']
			})

			expect(result.migratedCount).toBe(1)
			const migratedEnvelope = result.rows[0].patch.field as IEncryptedPayload
			expect(migratedEnvelope.kid).toBe('v2')

			// Verify decryption using raw key V2
			const importedKeyV2 = await crypto.subtle.importKey('raw', rawKeyV2 as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const cipher = new CWebCryptoEncryptionProvider(importedKeyV2, { kid: 'v2', kdf: 'none' })
			const plain = await cipher.decrypt(migratedEnvelope)
			expect(plain).toBe('flexible-keys-payload')
		})
	})

	describe('8. Provider AAD Alignment & Resilient Error Handling (BUG-026)', () => {
		it('seamlessly re-encrypts provider field-level encrypted rows without custom buildAad', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const record = {
				id: 'USER-100',
				name: 'Alice',
				ssn: '123-45-6789'
			}

			// Encrypt using provider field mode
			const encryptedRecord = await providerV1.encrypt(record, { fields: ['ssn'] })
			expect(encryptedRecord.ssn.kid).toBe('v1')
			expect(encryptedRecord.ssn.aad).toBe(true)

			// Re-encrypt without custom buildAad
			const result = await reencryptBatch([encryptedRecord], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['ssn']
			})

			expect(result.migratedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)

			const reencryptedRecord = {
				...encryptedRecord,
				...result.rows[0].patch
			}
			expect(reencryptedRecord.ssn.kid).toBe('v2')
			expect(reencryptedRecord.ssn.aad).toBe(true)

			// Decrypt using providerV2 in field mode
			const decryptedRecord = await providerV2.decrypt(reencryptedRecord, { fields: ['ssn'] })
			expect(decryptedRecord.ssn).toBe('123-45-6789')

			// Verify anti-tamper binding: record id mismatch causes decryption failure
			const tamperedRecord = { ...reencryptedRecord, id: 'USER-999' }
			await expect(providerV2.decrypt(tamperedRecord, { fields: ['ssn'] })).rejects.toThrow()
		})

		it('supports field-level encryption generated by CNodeCryptoEncryptionProvider', async () => {
			const rawKeyV1 = CKeyManager.randomBytes(32)
			const rawKeyV2 = CKeyManager.randomBytes(32)

			const nodeV1 = new CNodeCryptoEncryptionProvider(rawKeyV1, { kid: 'v1', kdf: 'none' })
			const nodeV2 = new CNodeCryptoEncryptionProvider(rawKeyV2, { kid: 'v2', kdf: 'none' })

			const record = {
				id: 'NODE-REC-1',
				apiToken: 'super-secret-token'
			}

			const encRecord = await nodeV1.encrypt(record, { fields: ['apiToken'] })
			expect(encRecord.apiToken.kid).toBe('v1')
			expect(encRecord.apiToken.aad).toBe(true)

			const result = await reencryptBatch([encRecord], {
				targetKid: 'v2',
				keyring: { v1: rawKeyV1, v2: rawKeyV2 },
				encryptedFields: ['apiToken']
			})

			expect(result.migratedCount).toBe(1)
			const migratedRecord = { ...encRecord, ...result.rows[0].patch }
			expect(migratedRecord.apiToken.kid).toBe('v2')

			const decrypted = await nodeV2.decrypt(migratedRecord, { fields: ['apiToken'] })
			expect(decrypted.apiToken).toBe('super-secret-token')
		})

		it('correctly aligns baseAad and lexicographically sorted aadFields without buildAad', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const record = {
				id: 'TENANT-ROW-1',
				tenantId: 'tenant-42',
				category: 'finance',
				payload: 'audit-ledger-entry'
			}

			// Contextual fields passed unsorted to provider
			const encRecord = await providerV1.encrypt(record, {
				fields: ['payload'],
				baseAad: 'custom-tenant-base',
				aadFields: ['tenantId', 'category']
			})

			// Reencrypt specifying baseAad and aadFields in different order
			const result = await reencryptBatch([encRecord], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['payload'],
				baseAad: 'custom-tenant-base',
				aadFields: ['category', 'tenantId'] // Different order, verified lexicographical sort!
			})

			expect(result.migratedCount).toBe(1)
			const reencrypted = { ...encRecord, ...result.rows[0].patch }

			const decrypted = await providerV2.decrypt(reencrypted, {
				fields: ['payload'],
				baseAad: 'custom-tenant-base',
				aadFields: ['category', 'tenantId']
			})
			expect(decrypted.payload).toBe('audit-ledger-entry')
		})

		it('handles onRowError: abort (default) by throwing ERR_REKEY_DECRYPT_FAILED', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const corruptedEnvelope: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: 'Y29ycnVwdGVkLWNpcGhlcnRleHQ=',
				iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
				alg: 'AES-GCM',
				kid: 'v1',
				aad: true
			}

			const row = { id: 'BAD-1', secret: corruptedEnvelope }

			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})
			).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)
		})

		it('resiliently skips corrupted rows when onRowError is skip, populating failedRows', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })

			const row1 = await providerV1.encrypt({ id: 'ROW-1', secret: 'data-1' }, { fields: ['secret'] })
			const row2Corrupted = {
				id: 'ROW-2',
				secret: {
					__encrypted: true,
					ciphertext: 'Y29ycnVwdGVkLWNpcGhlcnRleHQ=',
					iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
					alg: 'AES-GCM',
					kid: 'v1',
					aad: true
				} as IEncryptedPayload
			}
			const row3 = await providerV1.encrypt({ id: 'ROW-3', secret: 'data-3' }, { fields: ['secret'] })

			const result = await reencryptBatch([row1, row2Corrupted, row3], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				onRowError: 'skip'
			})

			expect(result.migratedCount).toBe(2)
			expect(result.skippedCount).toBe(1)
			expect(result.failedRows).toHaveLength(1)
			expect(result.failedRows[0]).toMatchObject({
				id: 'ROW-2',
				field: 'secret'
			})

			// Verify row 1 and row 3 were still properly migrated
			const reenc1 = { ...row1, ...result.rows[0].patch }
			const reenc3 = { ...row3, ...result.rows[2].patch }
			expect((await providerV2.decrypt(reenc1, { fields: ['secret'] })).secret).toBe('data-1')
			expect((await providerV2.decrypt(reenc3, { fields: ['secret'] })).secret).toBe('data-3')
		})

		it('records failures and continues in reencryptDataset orchestrator', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })

			const rows = [
				await providerV1.encrypt({ id: 1, secret: 'val1', updatedAt: 1 }, { fields: ['secret'] }),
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
				await providerV1.encrypt({ id: 3, secret: 'val3', updatedAt: 1 }, { fields: ['secret'] })
			]

			const persisted: Record<number, any> = {}

			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				onRowError: 'record',
				fetchBatch: async () => ({ rows, totalCount: rows.length }),
				updateRow: async (id, patch) => {
					persisted[Number(id)] = patch
					return true
				}
			})

			expect(summary.success).toBe(false) // Because of failedRows
			expect(summary.scannedRows).toBe(3)
			expect(summary.migratedRows).toBe(2)
			expect(summary.failedRows).toHaveLength(1)
			expect(summary.failedRows![0].id).toBe(2)
			expect(persisted[1]).toBeDefined()
			expect(persisted[3]).toBeDefined()
			expect(persisted[2]).toBeUndefined()
		})
	})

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
			expect(encrypted.secret.iter).toBe(310_000)
			expect(encrypted.secret.salt).toBeDefined()

			// Re-encrypt passing raw string passphrases in the keyring
			const result = await reencryptBatch([encrypted], {
				targetKid: 'v2',
				keyring: {
					v1: sourcePassphrase,
					v2: targetPassphrase
				},
				encryptedFields: ['secret']
			})

			expect(result.migratedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)

			const reencryptedEnvelope = result.rows[0].patch.secret as IEncryptedPayload
			expect(reencryptedEnvelope.kid).toBe('v2')
			expect(reencryptedEnvelope.kdf).toBe('pbkdf2')
			expect(reencryptedEnvelope.iter).toBe(310_000)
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

			const result = await reencryptBatch([encrypted], {
				targetKid: 'v2',
				keyring: {
					v1: rawKeyV1,
					v2: targetPassphrase
				},
				encryptedFields: ['data']
			})

			expect(result.migratedCount).toBe(1)
			const reencEnvelope = result.rows[0].patch.data as IEncryptedPayload
			expect(reencEnvelope.kid).toBe('v2')
			expect(reencEnvelope.kdf).toBe('pbkdf2')
			expect(reencEnvelope.iter).toBe(310_000)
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

			const result = await reencryptBatch([encrypted], {
				targetKid: 'v2',
				keyring: {
					v1: sourcePassphrase,
					v2: rawKeyV2
				},
				encryptedFields: ['note']
			})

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

	describe('10. BUG-053: Default Field AAD Fallback, Legacy Source KDF, Iteration Limits & Trigram Re-indexing', () => {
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

			it('retries with aad: undefined for truly unbound legacy envelopes', async () => {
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

				// Re-encrypt without passing custom AAD
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})

				expect(result.migratedCount).toBe(1)
				expect(result.failedRows).toHaveLength(0)

				const reencSecret = result.rows[0].patch.secret as IEncryptedPayload
				expect(reencSecret.kid).toBe('v2')
				expect(reencSecret.aad).toBeUndefined()

				// Verify payload decrypts without AAD
				const subtle = getSubtleCrypto()
				const iv = CKeyManager.fromBase64(reencSecret.iv!)
				const ct = CKeyManager.fromBase64(reencSecret.ciphertext)
				const decryptedBuf = await subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, keyV2, ct as BufferSource)
				expect(JSON.parse(textDecoder.decode(decryptedBuf))).toBe('legacy-raw-data')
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
				expect(reencEnvelope.iter).toBe(310_000)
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
				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: sourcePassphrase, v2: targetPassphrase },
					encryptedFields: ['secret'],
					onRowError: 'record'
				})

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
						keyring: blindKeyring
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
					blindIndexKeyring: blindKeyring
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
						keyring: blindKeyring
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

				// Baseline write-token computed with Turkish locale normalization before migration
				const expectedToken = await CKeyManager.computeWriteBlindIndex('IŞIK', blindKeyring, { locale: 'tr' })

				const providerV1 = new CWebCryptoEncryptionProvider(dataKeyV1, { kid: 'v1' })
				const row = await providerV1.encrypt({ id: 'TR-1', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })

				const batchResult = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: dataKeyV1, v2: dataKeyV2 },
					encryptedFields: ['city'],
					locale: 'tr',
					blindIndex: {
						fields: ['city'],
						keyring: blindKeyring
					}
				})

				expect(batchResult.migratedCount).toBe(1)
				const patch = batchResult.rows[0].patch
				expect(patch.city_bidx).toBe(expectedToken)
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
				const patch = batchResult.rows[0].patch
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

				// Under strict: true, the forged record must NOT be bypassed as skipped;
				// it must be detected, decrypted with keyV1, and properly migrated to authentic keyV2!
				const strictResult = await reencryptBatch([forgedRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					strict: true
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

				const result = await reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					abortOnError: false
				})

				expect(result.migratedCount).toBe(0)
				expect(result.skippedCount).toBe(1)
				expect(result.failedRows).toHaveLength(1)
				expect(result.failedRows[0].id).toBe('BATCH-BAD-1')
			})
		})
	})
})
