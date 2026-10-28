/**
 * Katlux Batch Re-Encryption & Key Migration Orchestrator
 *
 * Implements storage-agnostic, memory-bounded batch re-encryption and
 * key migration pipelines for persistent datasets across key rotation lifecycles.
 */

import { CKeyManager } from './CKeyManager'
import { isEncrypted } from './index'
import { getSubtleCrypto, textDecoder, textEncoder } from './cryptoUtils'
import type {
	IEncryptedPayload,
	IReencryptBatchOptions,
	IReencryptBatchResult,
	IReencryptDatasetOptions,
	IMigrationProgress,
	IMigrationSummary
} from './types'

/**
 * Builds standard contextual AAD string matching Katlux AEAD convention.
 */
function buildAadString(
	row: any,
	field: string,
	baseAad?: string,
	aadFields?: string[],
	recordId?: string | number
): string {
	const base = baseAad || ''
	let recId = ''
	if (row && typeof row === 'object' && (row.id !== undefined || row._id !== undefined)) {
		recId = String(row.id ?? row._id)
	} else if (recordId !== undefined && recordId !== null && recordId !== '') {
		recId = String(recordId)
	}
	const recordPart = recId ? `|record:${recId}` : ''
	let contextPart = ''
	if (aadFields && aadFields.length > 0 && row && typeof row === 'object') {
		const sortedFields = [...aadFields].sort()
		const parts: string[] = []
		for (const f of sortedFields) {
			const v = row[f]
			let serialized = ''
			if (v === null) {
				serialized = 'null'
			} else if (v !== undefined) {
				serialized = typeof v === 'object' ? JSON.stringify(v) : String(v)
			}
			parts.push(`${f}=${serialized}`)
		}
		contextPart = `|ctx:${parts.join(',')}`
	}
	return `aad:${base}${recordPart}${contextPart}|field:${field}`
}

/**
 * Resolves a key provider entry from the keyring into a valid Web Crypto CryptoKey.
 */
async function resolveKeyringKey(
	kid: string,
	keyProv: CryptoKey | string | Uint8Array | (() => Promise<CryptoKey>)
): Promise<CryptoKey> {
	let resolved: any
	if (typeof keyProv === 'function') {
		resolved = await keyProv()
	} else {
		resolved = keyProv
	}

	if (resolved && typeof resolved === 'object' && resolved.algorithm) {
		return resolved as CryptoKey
	}

	const subtle = getSubtleCrypto()
	if (resolved instanceof Uint8Array || resolved instanceof ArrayBuffer) {
		return await subtle.importKey('raw', resolved as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
	}

	if (typeof resolved === 'string') {
		const phraseBytes = textEncoder.encode(resolved)
		try {
			const hash = await subtle.digest('SHA-256', phraseBytes)
			return await subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
		} finally {
			phraseBytes.fill(0)
		}
	}

	throw new Error(`[reencryptBatch] ERR_REKEY_KEY_INVALID: Key '${kid}' in keyring has an unsupported type.`)
}

/**
 * Re-encrypts an array of row objects in memory, selectively updating fields that
 * do not match targetKid and updating HMAC blind index columns if configured.
 *
 * @param rows - Array of database records or document objects
 * @param options - Re-encryption options including targetKid, keyring, and field configs
 * @returns Batch processing result detailing modified rows, patches, and metrics
 */
export async function reencryptBatch<TRow = any>(
	rows: TRow[],
	options: IReencryptBatchOptions<TRow>
): Promise<IReencryptBatchResult<TRow>> {
	if (!rows || rows.length === 0) {
		return {
			rows: [],
			scannedCount: 0,
			migratedCount: 0,
			skippedCount: 0
		}
	}

	if (!options.targetKid) {
		throw new Error('[reencryptBatch] Target key identifier (targetKid) is required.')
	}
	if (!options.keyring) {
		throw new Error('[reencryptBatch] Keyring dictionary is required.')
	}

	// Key cache scoped to this batch execution
	const keyCache = new Map<string, CryptoKey>()
	const getKey = async (kid: string): Promise<CryptoKey> => {
		const cached = keyCache.get(kid)
		if (cached) return cached

		const keyProv = options.keyring[kid]
		if (!keyProv) {
			throw new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${kid}' was not found in keyring.`)
		}

		const cryptoKey = await resolveKeyringKey(kid, keyProv)
		keyCache.set(kid, cryptoKey)
		return cryptoKey
	}

	// Pre-resolve target key (fail-fast if missing)
	const targetKey = await getKey(options.targetKid)

	const subtle = getSubtleCrypto()
	const getRowId = options.getRowId ?? ((r: any) => {
		if (r && typeof r === 'object') {
			if (r.id !== undefined) return r.id
			if (r._id !== undefined) return r._id
			if (r.uuid !== undefined) return r.uuid
			if (r.key !== undefined) return r.key
		}
		return undefined as any
	})

	const versionField = options.versionField ?? 'updatedAt'
	const getVersion = (r: any) => {
		if (r && typeof r === 'object') {
			if (r[versionField] !== undefined) return r[versionField]
			if (r.version !== undefined) return r.version
			if (r.updatedAt !== undefined) return r.updatedAt
			if (r._version !== undefined) return r._version
		}
		return undefined
	}

	const resultRows: Array<{
		row: TRow
		id: string | number
		needsUpdate: boolean
		patch: Partial<TRow>
		expectedVersion: any
		updatedFields: string[]
		skippedFields: string[]
	}> = []

	const failedRows: Array<{ id: any; field: string; error: Error | string }> = []
	let migratedCount = 0
	let skippedCount = 0

	for (const row of rows) {
		const rowId = getRowId(row)
		const expectedVersion = getVersion(row)
		const patch: any = {}
		const updatedFields: string[] = []
		const skippedFields: string[] = []

		for (const field of options.encryptedFields) {
			const val = (row as any)[field]

			// Skip if value is not an encrypted envelope
			if (!isEncrypted(val)) {
				skippedFields.push(field)
				continue
			}

			const envelope = val as IEncryptedPayload

			// Check if already on targetKid (idempotency)
			if (envelope.kid === options.targetKid && !options.force) {
				skippedFields.push(field)
				continue
			}

			// Identify source key
			const sourceKid = envelope.kid || 'default'
			let sourceKey: CryptoKey
			try {
				sourceKey = await getKey(sourceKid)
			} catch (err: any) {
				if (!envelope.kid && Object.keys(options.keyring).length === 1) {
					sourceKey = await getKey(Object.keys(options.keyring)[0])
				} else {
					if (options.onRowError === 'skip' || options.onRowError === 'record') {
						const keyErr = new Error(
							`[reencryptBatch] ERR_KEY_NOT_FOUND: Key '${sourceKid}' for field '${field}' on row '${rowId}' not found in keyring`
						)
						;(keyErr as any).code = 'ERR_KEY_NOT_FOUND'
						console.warn(keyErr.message)
						failedRows.push({ id: rowId, field, error: keyErr })
						skippedFields.push(field)
						continue
					}
					throw err
				}
			}

			// Resolve contextual AAD
			let aad: Uint8Array | undefined
			if (options.buildAad) {
				const customAad = options.buildAad(row, field)
				if (customAad) {
					aad = typeof customAad === 'string'
						? textEncoder.encode(customAad)
						: (customAad instanceof Uint8Array ? customAad : new Uint8Array(customAad))
				}
			} else if (options.baseAad !== undefined || options.aadFields || envelope.aad === true) {
				const aadStr = buildAadString(row, field, options.baseAad, options.aadFields, rowId)
				aad = textEncoder.encode(aadStr)
			}

			// Decrypt source ciphertext
			const ivBytes = CKeyManager.fromBase64(envelope.iv!)
			let ciphertextBytes = CKeyManager.fromBase64(envelope.ciphertext)
			if (envelope.tag) {
				const tagBytes = CKeyManager.fromBase64(envelope.tag)
				const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
				combined.set(ciphertextBytes, 0)
				combined.set(tagBytes, ciphertextBytes.length)
				ciphertextBytes = combined
			}

			const decryptParams: AesGcmParams = {
				name: 'AES-GCM',
				iv: ivBytes as BufferSource
			}
			if (aad && aad.byteLength > 0) {
				decryptParams.additionalData = aad as BufferSource
			}

			let decryptedBuffer: ArrayBuffer
			try {
				decryptedBuffer = await subtle.decrypt(decryptParams, sourceKey, ciphertextBytes as BufferSource)
			} catch (err: any) {
				const decryptErr = new Error(
					`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Decryption of field '${field}' on row '${rowId}' with key '${sourceKid}' failed: ${err?.message || 'Authentication tag mismatch'}`
				)
				;(decryptErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
				if (options.onRowError === 'skip' || options.onRowError === 'record') {
					console.warn(decryptErr.message)
					failedRows.push({ id: rowId, field, error: decryptErr })
					skippedFields.push(field)
					continue
				}
				throw decryptErr
			}

			try {
				// Re-encrypt with fresh 96-bit (12-byte) IV and targetKey
				const newIv = CKeyManager.randomBytes(12)
				const encryptParams: AesGcmParams = {
					name: 'AES-GCM',
					iv: newIv as BufferSource
				}
				if (aad && aad.byteLength > 0) {
					encryptParams.additionalData = aad as BufferSource
				}

				const newCiphertextBuffer = await subtle.encrypt(
					encryptParams,
					targetKey,
					decryptedBuffer
				)

				const newEnvelope: IEncryptedPayload = {
					__encrypted: true,
					ciphertext: CKeyManager.toBase64(newCiphertextBuffer),
					iv: CKeyManager.toBase64(newIv),
					alg: 'AES-GCM',
					kid: options.targetKid,
					...(envelope.salt ? { salt: envelope.salt } : {}),
					...(aad && aad.byteLength > 0 ? { aad: true } : {})
				}

				patch[field] = newEnvelope
				updatedFields.push(field)

				// Update HMAC Blind Index if configured for this field
				if (options.blindIndex && options.blindIndex.fields.includes(field)) {
					const jsonStr = textDecoder.decode(decryptedBuffer)
					let plainVal: any
					try {
						plainVal = JSON.parse(jsonStr)
					} catch {
						plainVal = jsonStr
					}

					const writeToken = await CKeyManager.computeWriteBlindIndex(plainVal, options.blindIndex.keyring)
					const bidxCol = options.blindIndex.columnMap?.[field] ?? `${field}_bidx`
					patch[bidxCol] = writeToken
					updatedFields.push(bidxCol)
				}
			} catch (err: any) {
				if (options.onRowError === 'skip' || options.onRowError === 'record') {
					console.warn(`[reencryptBatch] Encryption failed for field '${field}' on row '${rowId}':`, err?.message || err)
					failedRows.push({ id: rowId, field, error: err })
					skippedFields.push(field)
					continue
				}
				throw err
			} finally {
				// Best-effort memory zeroization of decrypted intermediate buffer
				new Uint8Array(decryptedBuffer).fill(0)
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
			}
		}

		const needsUpdate = updatedFields.length > 0
		if (needsUpdate) {
			migratedCount++
		} else {
			skippedCount++
		}

		resultRows.push({
			row: needsUpdate ? { ...row, ...patch } : row,
			id: rowId,
			needsUpdate,
			patch,
			expectedVersion,
			updatedFields,
			skippedFields
		})
	}

	return {
		rows: resultRows,
		scannedCount: rows.length,
		migratedCount,
		skippedCount,
		failedRows
	}
}

/**
 * Universal storage-agnostic orchestrator for executing memory-bounded batch
 * re-encryption across database tables or remote datasets with optimistic concurrency.
 *
 * @param options - Dataset migration options including fetchBatch and updateRow adapters
 * @returns Final migration summary report with telemetry metrics
 */
export async function reencryptDataset<TRow = any>(
	options: IReencryptDatasetOptions<TRow>
): Promise<IMigrationSummary> {
	if (!options.fetchBatch) {
		throw new Error('[reencryptDataset] fetchBatch callback adapter is required.')
	}
	if (!options.updateRow && !options.dryRun) {
		throw new Error('[reencryptDataset] updateRow callback adapter is required when dryRun is false.')
	}

	const startTime = Date.now()
	const batchSize = options.batchSize ?? 100
	const maxRetries = options.maxRetries ?? 3
	let currentCursor = options.cursor
	let scannedRows = 0
	let migratedRows = 0
	let skippedRows = 0
	let conflictRows = 0
	const failedRows: Array<{ id: any; field: string; error: Error | string }> = []
	let completed = false

	const getRowId = options.getRowId ?? ((r: any) => {
		if (r && typeof r === 'object') {
			if (r.id !== undefined) return r.id
			if (r._id !== undefined) return r._id
			if (r.uuid !== undefined) return r.uuid
			if (r.key !== undefined) return r.key
		}
		return undefined as any
	})

	while (true) {
		// Cooperative cancellation check
		if (options.signal?.aborted) {
			break
		}

		const batchData = await options.fetchBatch(currentCursor, batchSize)
		const rows = batchData?.rows ?? []

		if (rows.length === 0) {
			completed = true
			break
		}

		const batchResult = await reencryptBatch(rows, options)
		if (batchResult.failedRows?.length) {
			failedRows.push(...batchResult.failedRows)
		}

		for (const item of batchResult.rows) {
			scannedRows++

			if (!item.needsUpdate) {
				skippedRows++
				continue
			}

			// Dry run mode validates keys and re-encryption without invoking updateRow
			if (options.dryRun === true) {
				migratedRows++
				continue
			}

			// Commit row update via caller's persistence adapter
			const updateSuccess = await options.updateRow(item.id, item.patch, item.expectedVersion)

			if (updateSuccess) {
				migratedRows++
			} else {
				// Optimistic lock conflict: row was modified concurrently by another process
				let resolved = false

				if (options.refetchRow) {
					for (let attempt = 1; attempt <= maxRetries; attempt++) {
						const freshRow = await options.refetchRow(item.id)
						if (!freshRow) {
							break
						}

						const retryBatch = await reencryptBatch([freshRow], options)
						if (retryBatch.failedRows?.length) {
							failedRows.push(...retryBatch.failedRows)
						}
						const retryItem = retryBatch.rows[0]

						// Check if concurrent writer already migrated the field
						if (!retryItem.needsUpdate) {
							skippedRows++
							resolved = true
							break
						}

						const retrySuccess = await options.updateRow(
							retryItem.id,
							retryItem.patch,
							retryItem.expectedVersion
						)

						if (retrySuccess) {
							migratedRows++
							resolved = true
							break
						}
					}
				}

				if (!resolved) {
					conflictRows++
				}
			}
		}

		// Update cursor for pagination
		if (batchData.nextCursor !== undefined) {
			currentCursor = batchData.nextCursor
		} else {
			const lastRow = rows[rows.length - 1]
			currentCursor = getRowId(lastRow)
		}

		// Emit progress telemetry
		if (options.onProgress) {
			const percentComplete = (batchData.totalCount && batchData.totalCount > 0)
				? Math.min(100, Math.round((scannedRows / batchData.totalCount) * 100))
				: undefined

			options.onProgress({
				scannedRows,
				migratedRows,
				skippedRows,
				conflictRows,
				failedRows: failedRows.length,
				currentCursor,
				percentComplete
			})
		}

		// Check pagination termination condition
		if (batchData.nextCursor === undefined || rows.length < batchSize) {
			completed = true
			break
		}
	}

	return {
		success: conflictRows === 0 && failedRows.length === 0,
		scannedRows,
		migratedRows,
		skippedRows,
		conflictRows,
		lastProcessedCursor: currentCursor,
		completed,
		durationMs: Date.now() - startTime,
		failedRows
	}
}
