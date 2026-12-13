import { getSubtleCrypto, DEFAULT_PBKDF2_ITERATIONS, resolveKeyringEntry } from '../cryptoUtils'
import type { IReencryptBatchOptions, IReencryptBatchResult } from '../types'
import type { TDataRow } from '../../types'
import {
	createBatchKeyLookup,
	extractDefaultRowId,
	resolveKeyringKey
} from './reencryptKeyring'
import {
	processRowFieldReencryption,
	validateReindexTokenVersioning,
	type IRowTargetKeyContext
} from './reencryptField'

function resolveRowVersion(r: unknown, versionField: string): unknown {
	if (r && typeof r === 'object') {
		const rec = r as Record<string, unknown>
		if (rec[versionField] !== undefined) return rec[versionField]
		if (rec.version !== undefined) return rec.version
		if (rec.updatedAt !== undefined) return rec.updatedAt
		if (rec._version !== undefined) return rec._version
	}
	return undefined
}

/**
 * Re-encrypts an array of row objects in memory, selectively updating fields that
 * do not match targetKid and updating HMAC blind index columns if configured.
 *
 * @param rows - Array of database records or document objects
 * @param options - Re-encryption options including targetKid, keyring, and field configs
 * @returns Batch processing result detailing modified rows, patches, and metrics
 */
export async function reencryptBatch<TRow = TDataRow>(
	rows: TRow[],
	options: IReencryptBatchOptions<TRow>
): Promise<IReencryptBatchResult<TRow>> {
	if (!rows || rows.length === 0) {
		return {
			rows: [],
			scannedCount: 0,
			migratedCount: 0,
			skippedCount: 0,
			failedRows: []
		}
	}

	if (!options.targetKid) {
		throw new Error('[reencryptBatch] Target key identifier (targetKid) is required.')
	}
	if (!options.keyring) {
		throw new Error('[reencryptBatch] Keyring dictionary is required.')
	}

	validateReindexTokenVersioning(options)

	const defaultKdf = options.kdf || 'pbkdf2'
	const defaultIterations = options.kdfIterations ?? DEFAULT_PBKDF2_ITERATIONS
	const getKey = createBatchKeyLookup(options, defaultKdf, defaultIterations)

	// Pre-resolve target key and KDF metadata (fail-fast if missing or invalid)
	const targetEntry = resolveKeyringEntry(options.keyring, options.targetKid)
	if (!targetEntry) {
		const missingErr: Error & { code?: string } = new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${options.targetKid}' was not found in keyring.`)
		missingErr.code = 'ERR_REKEY_KEY_MISSING'
		throw missingErr
	}
	const targetKeyProv = targetEntry.entry

	const targetResolved = await resolveKeyringKey(
		options.targetKid,
		targetKeyProv,
		undefined,
		defaultKdf,
		defaultIterations,
		options.kdfSalt,
		{
			maxAllowedIterations: options.maxAllowedIterations,
			strict: options.strict,
			allowInsecureKdf: options.allowInsecureKdf
		}
	)
	const targetKey = targetResolved.key
	const targetKdfMeta = targetResolved.kdfMeta

	const subtle = getSubtleCrypto()
	const getRowId: (r: TRow) => string | number = options.getRowId ?? extractDefaultRowId
	const effectiveOnRowError: 'abort' | 'skip' | 'record' = options.abortOnError === true
		? 'abort'
		: (options.abortOnError === false ? (options.onRowError ?? 'record') : (options.onRowError ?? 'abort'))

	const versionField = options.versionField ?? 'updatedAt'

	const resultRows: IReencryptBatchResult<TRow>['rows'] = []
	const failedRows: Array<{ id: string | number; field: string; error: Error | string }> = []
	let migratedCount = 0
	let skippedCount = 0
	let aborted = false

	for (const row of rows) {
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		const rowId = getRowId(row)
		const expectedVersion = resolveRowVersion(row, versionField)
		if (expectedVersion === undefined) {
			if (options.strict) {
				const versionErr = new Error(`[reencryptBatch] Record "${rowId}" lacks required concurrency version field "${versionField}" under strict mode.`)
				if (options.abortOnError === true) {
					throw versionErr
				}
				failedRows.push({ id: rowId, field: versionField, error: versionErr })
				skippedCount++
				resultRows.push({
					row,
					id: rowId,
					needsUpdate: false,
					patch: {},
					expectedVersion,
					updatedFields: [],
					skippedFields: [...options.encryptedFields]
				})
				continue
			}
			console.warn(
				`[reencryptBatch] WARNING: Record "${rowId}" has no concurrency version field ("${versionField}"). Optimistic concurrency (CAS) is skipped.`
			)
		}

		const patch: Record<string, unknown> = {}
		const updatedFields: string[] = []
		const skippedFields: string[] = []

		const handleFieldError = (err: Error, fieldName: string): boolean => {
			if (effectiveOnRowError === 'skip' || effectiveOnRowError === 'record') {
				console.warn(err.message || err)
				failedRows.push({ id: rowId, field: fieldName, error: err })
				skippedFields.push(fieldName)
				return true
			}
			return false
		}

		let rowTargetKey = targetKey
		let rowTargetKdfMeta = targetKdfMeta
		let rowKeyResolved = false

		const getRowTargetKey = async (): Promise<IRowTargetKeyContext> => {
			if (!rowKeyResolved) {
				if (options.perRowSalt && !options.kdfSalt && Boolean(targetKdfMeta)) {
					const perRowResolved = await resolveKeyringKey(
						options.targetKid,
						targetKeyProv,
						undefined,
						defaultKdf,
						defaultIterations,
						undefined,
						{
							maxAllowedIterations: options.maxAllowedIterations,
							strict: options.strict,
							allowInsecureKdf: options.allowInsecureKdf
						}
					)
					rowTargetKey = perRowResolved.key
					rowTargetKdfMeta = perRowResolved.kdfMeta
				}
				rowKeyResolved = true
			}
			return { targetKey: rowTargetKey, targetKdfMeta: rowTargetKdfMeta }
		}

		for (const field of options.encryptedFields) {
			await processRowFieldReencryption({
				row,
				rowId,
				field,
				options,
				subtle,
				targetKey,
				getKey,
				getRowId,
				getRowTargetKey,
				handleFieldError,
				patch,
				updatedFields,
				skippedFields
			})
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
			patch: patch as Partial<TRow>,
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
		failedRows,
		aborted
	}
}

