/**
 * Katlux Batch Re-Encryption & Key Migration Orchestrator
 *
 * Implements storage-agnostic, memory-bounded batch re-encryption and
 * key migration pipelines for persistent datasets across key rotation lifecycles.
 */

import { CKeyManager } from './CKeyManager'
import { lookupKeyringEntry } from './cryptoUtils'
import { extractDefaultRowId } from './reencrypt/reencryptKeyring'
import { reencryptBatch } from './reencrypt/reencryptBatch'
import { validateReindexTokenVersioning } from './reencrypt/reencryptField'
import type {
	IReencryptBatchOptions,
	IReencryptDatasetOptions,
	IMigrationSummary
} from './types'
import type { TDataRow } from '../types'

export { buildAadString } from './reencrypt/reencryptKeyring'
export { reencryptBatch } from './reencrypt/reencryptBatch'
export { isFieldBlindIndexStale, validateReindexTokenVersioning } from './reencrypt/reencryptField'

/**
 * Universal storage-agnostic orchestrator for executing memory-bounded batch
 * re-encryption across database tables or remote datasets with optimistic concurrency.
 *
 * @param options - Dataset migration options including fetchBatch and updateRow adapters
 * @returns Final migration summary report with telemetry metrics
 */
export async function reencryptDataset<TRow = TDataRow>(
	options: IReencryptDatasetOptions<TRow>
): Promise<IMigrationSummary> {
	if (!options.fetchBatch) {
		throw new Error('[reencryptDataset] fetchBatch callback adapter is required.')
	}
	if (!options.updateRow && !options.dryRun) {
		throw new Error('[reencryptDataset] updateRow callback adapter is required when dryRun is false.')
	}

	validateReindexTokenVersioning(options)

	const startTime = Date.now()
	const batchSize = options.batchSize ?? 100
	const maxRetries = options.maxRetries ?? 3
	let currentCursor = options.cursor
	let scannedRows = 0
	let migratedRows = 0
	let skippedRows = 0
	let conflictRows = 0
	const failedRows: Array<{ id: string | number; field: string; error: Error | string }> = []
	let completed = false

	const effectiveOnRowError: 'abort' | 'skip' | 'record' = options.abortOnError
		? 'abort'
		: (options.onRowError ?? 'record')

	const effectiveOptions: IReencryptBatchOptions<TRow> = {
		...options,
		onRowError: effectiveOnRowError,
		signal: undefined, // reencryptDataset coordinates cancellation at batch boundaries
		kdfSalt: options.perRowSalt
			? undefined
			: (options.kdfSalt ?? (typeof lookupKeyringEntry(options.keyring, options.targetKid) === 'string'
				? CKeyManager.toBase64(CKeyManager.randomBytes(16))
				: undefined))
	}

	const getRowId: (r: TRow) => string | number = options.getRowId ?? extractDefaultRowId

	let aborted = false
	while (true) {
		// Cooperative cancellation check
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		const batchData = await options.fetchBatch(currentCursor, batchSize)
		const rows = batchData?.rows ?? []

		if (rows.length === 0) {
			completed = true
			break
		}

		const batchResult = await reencryptBatch(rows, effectiveOptions)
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

						const retryBatch = await reencryptBatch([freshRow], effectiveOptions)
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

		if (aborted) {
			break
		}

		// Update cursor for pagination
		if (batchData.nextCursor !== undefined) {
			currentCursor = batchData.nextCursor
		} else {
			const lastRow = rows[rows.length - 1]
			currentCursor = getRowId(lastRow)
		}

		// Emit progress telemetry & checkpointing
		if (options.onProgress) {
			const percentComplete = (batchData.totalCount && batchData.totalCount > 0)
				? Math.min(100, Math.round((scannedRows / batchData.totalCount) * 100))
				: undefined

			await options.onProgress({
				scannedRows,
				migratedRows,
				skippedRows,
				conflictRows,
				failedRows: failedRows.length,
				failedRowIds: Array.from(new Set(failedRows.map(f => f.id))),
				currentCursor,
				percentComplete,
				lastProcessedId: currentCursor,
				count: scannedRows,
				checkpoint: {
					lastProcessedId: currentCursor,
					count: scannedRows
				}
			})
		}

		// Check cancellation condition at batch boundary
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		// Check pagination termination condition
		if (batchData.nextCursor === undefined || rows.length < batchSize) {
			completed = true
			break
		}
	}

	return {
		success: !aborted && conflictRows === 0 && failedRows.length === 0,
		scannedRows,
		migratedRows,
		skippedRows,
		conflictRows,
		lastProcessedCursor: currentCursor,
		completed: !aborted && completed,
		durationMs: Date.now() - startTime,
		failedRows,
		failedRowIds: Array.from(new Set(failedRows.map(f => f.id))),
		aborted
	}
}
