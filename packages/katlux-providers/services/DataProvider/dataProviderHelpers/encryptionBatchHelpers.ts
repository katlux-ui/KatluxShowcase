import type { IProviderEncryptionOptions, TDataRow } from '../../types'
import { isEncryptedPayload } from '../../utils/filterLogic'
import { buildEncryptionContext, getCipherProvider, isDataEncrypted, type ISetDataChunkedOptions } from '../encryptionHelpers'

/**
 * Minimal encryption/cache adapter surface shared across client providers.
 */
export interface IProviderEncryptionHost<TRow> {
	isEncryptionEnabled: boolean
	encryption?: IProviderEncryptionOptions
	searchIndex?: any
	idKey: string
	encryptRows(rows: TRow[]): Promise<TRow[]>
	encryptRowsChunked(rows: TRow[], options?: ISetDataChunkedOptions): Promise<TRow[]>
	indexPreEncryptedRows(rows: TRow[], options?: { chunkSize?: number; isStale?: () => boolean }): Promise<void>
	populateDecryptedCache(rows: TRow[], options?: { chunkSize?: number; isStale?: () => boolean }): Promise<void>
	cacheDecryptedRow(encryptedRow: any, decryptedRow: TRow): void
	getDecryptedRow(rowOrId: any): TRow | undefined
	decryptRows(rows: TRow[]): Promise<{ rows: TRow[]; decrypted: boolean }>
	invalidateDecryptedRow(rowOrId: any): void
}

function extractNodeId(row: any, idKey: string): string | number | undefined {
	if (!row || typeof row !== 'object') return undefined
	return row[idKey] ?? row.id ?? row._id
}

function recordDecryptedNodeMap<TRow>(
	nodeMap: Map<string | number, TRow> | undefined,
	idKey: string,
	row: any,
	decrypted: TRow | undefined
): void {
	if (!nodeMap || !decrypted) return
	const id = extractNodeId(row, idKey)
	if (id !== undefined && id !== null) {
		nodeMap.set(id, decrypted)
	}
}

/**
 * Processes incoming rows (pre-encrypted indexing or plaintext encryption + cache population)
 * shared by both flat and tree client data providers.
 */
export async function prepareIncomingEncryptedRows<TRow>(
	host: IProviderEncryptionHost<TRow>,
	rows: TRow[],
	options?: {
		populateCache?: boolean
		chunkedOptions?: ISetDataChunkedOptions
		decryptedNodeMap?: Map<string | number, TRow>
		requireConfiguredFields?: boolean
		isStale?: () => boolean
	}
): Promise<{ rows: TRow[]; preEncrypted: boolean; stale: boolean }> {
	if (!host.isEncryptionEnabled || rows.length === 0) {
		return { rows, preEncrypted: false, stale: Boolean(options?.isStale?.()) }
	}
	let isPreEnc = host.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
	if (isPreEnc && host.encryption?.preEncrypted === undefined && host.encryption?.fields && host.encryption.fields.length > 0) {
		const fields = host.encryption.fields
		const sampleLimit = Math.min(rows.length, 64)
		for (let i = 0; i < sampleLimit; i++) {
			const r = rows[i] as any
			if (!r || typeof r !== 'object' || r.__encrypted === true) continue
			for (let j = 0; j < fields.length; j++) {
				const v = r[fields[j]]
				if (v !== undefined && v !== null && (typeof v !== 'object' || v.__encrypted !== true)) {
					isPreEnc = false
					break
				}
			}
			if (!isPreEnc) break
		}
	}
	if (isPreEnc) {
		if (host.searchIndex) {
			await host.indexPreEncryptedRows(rows, { isStale: options?.isStale })
			if (options?.isStale?.()) return { rows, preEncrypted: true, stale: true }
		}
		if (options?.populateCache && host.encryption?.decryptedCache) {
			await host.populateDecryptedCache(rows, { isStale: options?.isStale })
			if (options?.isStale?.()) return { rows, preEncrypted: true, stale: true }
			if (options?.decryptedNodeMap) {
				for (let i = 0; i < rows.length; i++) {
					recordDecryptedNodeMap(options.decryptedNodeMap, host.idKey, rows[i], host.getDecryptedRow(rows[i]))
				}
			}
		}
		return { rows, preEncrypted: true, stale: Boolean(options?.isStale?.()) }
	}

	if (options?.requireConfiguredFields && !(host.encryption?.fields && host.encryption.fields.length > 0)) {
		return { rows, preEncrypted: false, stale: Boolean(options?.isStale?.()) }
	}

	const encryptedRows = options?.chunkedOptions
		? await host.encryptRowsChunked(rows, options.chunkedOptions)
		: await host.encryptRows(rows)

	if (options?.isStale?.()) {
		return { rows: encryptedRows, preEncrypted: false, stale: true }
	}

	if (options?.populateCache && host.encryption?.decryptedCache) {
		const fields = host.encryption?.fields
		for (let i = 0; i < encryptedRows.length; i++) {
			const plainCandidate = rows[i] as any
			const hasEncryptedEnvelope =
				plainCandidate &&
				typeof plainCandidate === 'object' &&
				(plainCandidate.__encrypted === true ||
					(fields && fields.some(f => {
						const v = plainCandidate[f]
						return v !== null && typeof v === 'object' && v.__encrypted === true
					})))
			if (!hasEncryptedEnvelope) {
				host.cacheDecryptedRow(encryptedRows[i], rows[i])
				recordDecryptedNodeMap(options.decryptedNodeMap, host.idKey, rows[i], rows[i])
			}
		}
	}
	return { rows: encryptedRows, preEncrypted: false, stale: false }
}

/**
 * Decrypts SSR hydration payloads when encryption is enabled and client decryption applies.
 */
export async function decryptSsrPayloadIfNeeded(
	result: any,
	encryption: IProviderEncryptionOptions | undefined,
	apiUrl: string,
	idKey: string,
	shouldSkipDecryption: boolean
): Promise<any> {
	if (!result) return result
	const cipherProvider = getCipherProvider(encryption)
	if (!cipherProvider) return result
	const shouldDecrypt = isDataEncrypted(cipherProvider, result) ||
		(!shouldSkipDecryption && Boolean(encryption?.fields && encryption.fields.length > 0))
	if (!shouldDecrypt) return result
	return cipherProvider.decrypt(result, buildEncryptionContext(encryption, apiUrl, idKey))
}

/**
 * Encrypts or indexes a newly created row for optimistic insertion into client caches.
 */
export async function prepareCreatedMutationRow<TRow>(
	host: IProviderEncryptionHost<TRow>,
	item: TRow,
	decryptedNodeMap?: Map<string | number, TRow>
): Promise<TRow> {
	if (!host.isEncryptionEnabled) return item
	const isPreEnc = host.encryption?.preEncrypted ?? isDataEncrypted(undefined, item)
	if (isPreEnc) {
		if (host.searchIndex) {
			await host.indexPreEncryptedRows([item])
		}
		if (host.encryption?.decryptedCache) {
			await host.populateDecryptedCache([item])
			recordDecryptedNodeMap(decryptedNodeMap, host.idKey, item, host.getDecryptedRow(item))
		}
		return item
	}
	const plainBeforeEncrypt = { ...(item as any) } as TRow
	const encryptedRows = await host.encryptRows([item])
	const encryptedItem = encryptedRows[0]
	if (host.encryption?.decryptedCache) {
		host.cacheDecryptedRow(encryptedItem, plainBeforeEncrypt)
		recordDecryptedNodeMap(decryptedNodeMap, host.idKey, encryptedItem, plainBeforeEncrypt)
	}
	return encryptedItem
}

/**
 * Merges and re-encrypts an updated row for optimistic updates across flat and tree API providers.
 */
export async function prepareUpdatedMutationRow<TRow>(
	host: IProviderEncryptionHost<TRow>,
	existingRow: TRow,
	targetId: string | number | undefined,
	updatedPlain: any,
	decryptedNodeMap?: Map<string | number, TRow>
): Promise<TRow> {
	if (!host.isEncryptionEnabled) {
		return { ...(existingRow as any), ...updatedPlain }
	}
	const isPreEnc = host.encryption?.preEncrypted ?? isDataEncrypted(undefined, updatedPlain)
	if (isPreEnc) {
		host.invalidateDecryptedRow(existingRow)
		if (targetId !== undefined) host.invalidateDecryptedRow(targetId)
		const merged = { ...(existingRow as any), ...updatedPlain } as TRow
		if (host.searchIndex) {
			await host.indexPreEncryptedRows([merged])
		}
		if (host.encryption?.decryptedCache) {
			await host.populateDecryptedCache([merged])
			const dec = host.getDecryptedRow(merged)
			if (dec && decryptedNodeMap && targetId !== undefined && targetId !== null) {
				decryptedNodeMap.set(targetId, dec)
			}
		}
		return merged
	}

	let existingPlain: any = host.getDecryptedRow(existingRow) ||
		(decryptedNodeMap && targetId !== undefined ? decryptedNodeMap.get(targetId) : undefined)
	if (!existingPlain) {
		existingPlain = existingRow
		const { rows: decRows, decrypted } = await host.decryptRows([existingRow])
		if (decrypted && decRows && decRows.length > 0) {
			existingPlain = decRows[0]
		}
	}
	const fullPlain = { ...existingPlain, ...updatedPlain } as TRow
	const [encryptedUpdated] = await host.encryptRows([fullPlain])
	host.invalidateDecryptedRow(existingRow)
	if (targetId !== undefined) host.invalidateDecryptedRow(targetId)
	if (host.encryption?.decryptedCache) {
		host.cacheDecryptedRow(encryptedUpdated, fullPlain)
		if (decryptedNodeMap && targetId !== undefined && targetId !== null) {
			decryptedNodeMap.set(targetId, fullPlain)
		}
	}
	return encryptedUpdated
}

/**
 * Resolves a field value for sorting, consulting decrypted cache and range buckets when encrypted.
 */
export function resolveEncryptedSortValue(
	row: any,
	field: string,
	rangeBuckets: any,
	encryption: IProviderEncryptionOptions | undefined,
	getDecryptedRow: (rowOrId: any) => any,
	searchIndex?: any,
	decryptedNodeMap?: Map<string | number, any>,
	idKey: string = 'id'
): any {
	if (!row || typeof row !== 'object') return undefined
	if (encryption?.decryptedCache) {
		const dec = getDecryptedRow(row) ?? decryptedNodeMap?.get(row?.[idKey] ?? row?.id)
		if (dec && dec[field] !== undefined) {
			return dec[field]
		}
	}
	const val = row[field]
	if (isEncryptedPayload(val) && rangeBuckets?.[field]) {
		if (row[`${field}_bucket`] !== undefined) return row[`${field}_bucket`]
		const entry = searchIndex?.getEntry(row, field)
		if (entry?.bucket !== undefined) return entry.bucket
	}
	return val
}

/**
 * Filters candidate rows using decrypted payloads when `searchIndex.requiresPostVerification` is enabled.
 */
export async function verifyEncryptedFilterCandidates<TRow>(
	host: IProviderEncryptionHost<TRow>,
	candidates: TRow[],
	filter: any,
	filterFields: string[],
	hasEncryptedField: (row: any, filter: any, fields?: string[]) => boolean
): Promise<TRow[]> {
	if (!candidates || candidates.length === 0) return []
	const cacheLimit = typeof host.encryption?.maxDecryptedCacheSize === 'number' &&
		Number.isFinite(host.encryption.maxDecryptedCacheSize) &&
		host.encryption.maxDecryptedCacheSize >= 1
		? Math.floor(host.encryption.maxDecryptedCacheSize)
		: 5000
	const shouldPopulateCache = Boolean(host.encryption?.decryptedCache && candidates.length <= cacheLimit)
	const chunkSize = 500
	const matchingCipherRows: TRow[] = []
	let warnedUncached = false

	for (let offset = 0; offset < candidates.length; offset += chunkSize) {
		const chunk = candidates.slice(offset, offset + chunkSize)
		let decryptedChunk: (TRow | undefined)[] = new Array(chunk.length)
		let decryptionOk = true

		if (host.encryption?.decryptedCache) {
			const uncachedIndices: number[] = []
			const uncachedRows: TRow[] = []
			for (let i = 0; i < chunk.length; i++) {
				const cand = chunk[i]
				if (cand === undefined || cand === null) continue
				const cached = host.getDecryptedRow(cand)
				if (cached !== undefined) {
					decryptedChunk[i] = cached
				} else {
					uncachedIndices.push(i)
					uncachedRows.push(cand)
				}
			}
			if (uncachedRows.length > 0) {
				const { rows: newlyDecrypted, decrypted } = await host.decryptRows(uncachedRows)
				decryptionOk = decrypted
				if (decrypted && newlyDecrypted) {
					for (let j = 0; j < uncachedRows.length; j++) {
						const dec = newlyDecrypted[j]
						decryptedChunk[uncachedIndices[j]] = dec
						if (shouldPopulateCache && dec !== undefined) {
							host.cacheDecryptedRow(uncachedRows[j], dec)
						}
					}
				}
			}
		} else {
			const { rows, decrypted } = await host.decryptRows(chunk)
			decryptionOk = decrypted
			decryptedChunk = decrypted ? rows : []
		}

		for (let i = 0; i < chunk.length; i++) {
			const cand = chunk[i]
			const dec = decryptedChunk[i]
			if (!dec) {
				if (hasEncryptedField(cand, filter, filterFields) || !decryptionOk) {
					if (!warnedUncached) {
						warnedUncached = true
						console.warn(
							'[Katlux Providers] Encrypted candidate skipped during search verification because decryption was unavailable.'
						)
					}
					continue
				}
				if (host.searchIndex!.verifyDecryptedRow(cand as TDataRow, filter)) {
					matchingCipherRows.push(cand)
				}
				continue
			}
			if (host.searchIndex!.verifyDecryptedRow(dec as TDataRow, filter)) {
				matchingCipherRows.push(cand)
			}
		}
	}
	return matchingCipherRows
}

