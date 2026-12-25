import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IBatchLoadedEvent, type IBatchProgress, type IDataFilter, type IProviderEncryptionOptions, type ISearchIndexFilterCapability } from '../../types'
import { extractFilterFieldNames, isEncryptedPayload } from '../../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../../utils/normalization'
import { resolveEffectiveMinSearchLength } from '../../EncryptionProvider/searchIndex/searchIndexTypes'

/**
 * Computes current batch loading progress percentage and counts.
 */
export function computeBatchProgress(loaded: number, total: number, capAt99: boolean = false): IBatchProgress {
	if (total <= 0) {
		return { loaded, total, percent: capAt99 ? 0 : 100 }
	}
	const rawPercent = Math.round((loaded / total) * 100)
	return {
		loaded,
		total,
		percent: capAt99 ? Math.min(99, rawPercent) : Math.min(100, rawPercent)
	}
}

/**
 * Safely invokes `onBatchLoaded` user callbacks without letting observer exceptions abort batching.
 */
export function emitBatchLoaded<TRow>(
	callback: ((batch: IBatchLoadedEvent<TRow>) => void) | undefined,
	event: IBatchLoadedEvent<TRow>
): void {
	if (!callback) return
	try {
		callback(event)
	} catch (e) {
		console.error('[Katlux Providers] onBatchLoaded error:', e)
	}
}

/**
 * Computes unloaded 1-based batch numbers intersecting `[startIndex, endIndex)`.
 */
export function computeMissingBatchNumbers(
	startIndex: number,
	endIndex: number,
	batchSize: number,
	totalRows: number,
	loadedBatches: ReadonlySet<number>
): number[] {
	if (batchSize <= 0 || endIndex <= startIndex) return []
	const startBatch = Math.floor(startIndex / batchSize) + 1
	const endBatch = Math.floor(Math.max(startIndex, endIndex - 1) / batchSize) + 1
	const maxBatch = totalRows > 0 ? Math.ceil(totalRows / batchSize) : Infinity
	const missing: number[] = []
	for (let b = startBatch; b <= endBatch && b <= maxBatch; b++) {
		if (!loadedBatches.has(b)) {
			missing.push(b)
		}
	}
	return missing
}

/**
 * Checks whether all expected batches for a dataset have been loaded.
 */
export function areAllBatchesLoaded(batchSize: number | false, totalRows: number, loadedCount: number): boolean {
	if (typeof batchSize !== 'number' || batchSize <= 0 || totalRows <= 0) return true
	const totalBatches = Math.ceil(totalRows / batchSize)
	return loadedCount >= totalBatches
}

/**
 * Handles on-demand filter/sort warnings or automatic remaining-batch ingestion according to policy.
 */
export async function applyOnDemandPolicy(
	policy: 'ingestAll' | 'warnOnly',
	contextLabel: string,
	ingestAllFn: () => Promise<void>,
	batchNoun: string = 'batches',
	onComplete?: () => Promise<void> | void
): Promise<void> {
	if (policy === 'ingestAll') {
		console.warn(
			`[Katlux Providers] ${contextLabel} applied with partial on-demand ${batchNoun}. Ingesting all remaining batches in background to ensure accurate results.`
		)
		void Promise.resolve(ingestAllFn())
			.then(() => onComplete?.())
			.catch(err => {
				console.error(`[Katlux Providers] Background ${batchNoun} ingestion failed during ${contextLabel}:`, err)
			})
	} else {
		console.warn(
			`[Katlux Providers] ${contextLabel} applied while on-demand ${batchNoun} are partially loaded. Some matching records may not be in memory.`
		)
	}
}

/**
 * Resolves text normalization options from search index configuration or provider locale settings.
 */
export function resolveNormalizeOptions(
	searchIndex: { options?: INormalizeOptions } | undefined,
	encryption: IProviderEncryptionOptions | undefined,
	instanceLocale?: string,
	optionsLocale?: string
): INormalizeOptions | undefined {
	if (searchIndex?.options) {
		return searchIndex.options
	}
	const effectiveLocale = instanceLocale ?? optionsLocale ?? encryption?.locale
	if (effectiveLocale || encryption?.asciiFold || encryption?.normalizer) {
		return {
			locale: effectiveLocale,
			asciiFold: encryption?.asciiFold,
			normalizer: encryption?.normalizer
		}
	}
	return undefined
}

/**
 * Returns true when `row` is an encrypted envelope or has any filter field stored in encrypted form.
 */
export function hasEncryptedRowFilterField(
	row: unknown,
	filter: IDataFilter | null,
	encryption?: IProviderEncryptionOptions,
	filterFields?: string[]
): boolean {
	if (!row || typeof row !== 'object') return false
	if (isEncryptedPayload(row)) return true
	const record = row as Record<string, unknown>
	const fields = filterFields ?? (filter ? extractFilterFieldNames(filter) : [])
	return fields.some(f => Boolean(encryption?.fields?.includes(f)) || isEncryptedPayload(record[f]))
}

const COMPOUND_OPERATORS = new Set<string>([
	EDataFilterOperator.And,
	EDataFilterOperator.Or,
	EDataFilterOperator.Nand,
	EDataFilterOperator.Nor
])

const RANGE_OPERATORS = new Set<string>([
	EDataFilterOperator.GreaterThan,
	EDataFilterOperator.GreaterThanOrEqual,
	EDataFilterOperator.LessThan,
	EDataFilterOperator.LessThanOrEqual,
	EDataFilterOperator.Between,
	'gt',
	'gte',
	'lt',
	'lte',
	'between'
])

const EXACT_EQ_OPERATORS = new Set<string>([
	EDataFilterOperator.Equal,
	EDataFilterOperator.NotEqual,
	'eq',
	'===',
	'ne',
	'!=='
])

const SET_OR_SUBSTRING_OPERATORS = new Set<string>([
	EDataFilterOperator.In,
	EDataFilterOperator.NotIn,
	'in',
	'nin',
	'notin'
])

const SUBSTRING_OPERATORS = new Set<string>([
	EDataFilterOperator.Contains,
	EDataFilterOperator.Like,
	'contains',
	'like'
])

/**
 * Returns true if the active filter targets any encrypted field lacking blind/range index support,
 * or uses an operator/query (e.g., short substring after normalization, regex, non-range on range-only field)
 * that cannot be satisfied purely by the index without plaintext inspection.
 */
export function hasUnindexedEncryptedFilter<TRow>(
	isEncryptionEnabled: boolean,
	filter: IDataFilter | null | undefined,
	sampleRows: TRow[],
	isFieldEncrypted: (field: string, rows: TRow[]) => boolean,
	searchIndex?: ISearchIndexFilterCapability,
	encryption?: IProviderEncryptionOptions
): boolean {
	if (!isEncryptionEnabled || !filter || filter.active === false) return false
	const rangeBuckets = encryption?.rangeBuckets || encryption?.shadowBuckets
	let hasWholeRowEnvelope = false
	for (let i = 0; i < sampleRows.length; i++) {
		const r = sampleRows[i]
		if (r !== undefined && r !== null && isEncryptedPayload(r)) {
			hasWholeRowEnvelope = true
			break
		}
	}

	const minSearchLength = resolveEffectiveMinSearchLength(
		searchIndex?.minSearchLength ?? encryption?.minSearchLength
	)
	const normSource: INormalizeOptions | undefined =
		(encryption?.locale || encryption?.asciiFold || encryption?.normalizer || encryption?.normalizerId)
			? {
				locale: encryption.locale,
				asciiFold: encryption.asciiFold,
				normalizer: encryption.normalizer,
				normalizerId: encryption.normalizerId
			}
			: searchIndex?.options

	const isShortSubstringValue = (rawVal: unknown): boolean => {
		if (Array.isArray(rawVal)) {
			if (rawVal.length === 0) return false
			return rawVal.some(item => isShortSubstringValue(item))
		}
		if (typeof rawVal !== 'string') return true
		const normalized = normalizeFilterValue(rawVal, normSource)
		return normalized.length < minSearchLength
	}

	const inspectNode = (node: IDataFilter | null | undefined): boolean => {
		if (!node || node.active === false) return false
		const nodeRecord = node as IDataFilter & { value?: unknown }
		const rawOp = node.operator ?? EDataFilterOperator.Equal
		const normOp = typeof rawOp === 'string' ? rawOp.toLowerCase().trim() : rawOp

		if (normOp === SEARCH_FILTER_NOT_OPERATOR) {
			const inner = (node.field ?? nodeRecord.value) as IDataFilter | null | undefined
			return inspectNode(inner)
		}

		const compoundChildren = Array.isArray(node.field)
			? node.field
			: (Array.isArray(nodeRecord.value) ? (nodeRecord.value as IDataFilter[]) : null)
		if ((COMPOUND_OPERATORS.has(rawOp) || COMPOUND_OPERATORS.has(normOp)) && compoundChildren) {
			return compoundChildren.some((child) => inspectNode(child as IDataFilter))
		}
		if (!node.field) return false
		const checkField = (fieldName: string, fieldValue: unknown): boolean => {
			const fieldEncrypted = hasWholeRowEnvelope || isFieldEncrypted(fieldName, sampleRows)
			if (!fieldEncrypted) return false

			const hasSearchIndex = Boolean(searchIndex?.isFieldIndexed?.(fieldName))
			const hasTrigramIndex = searchIndex?.isFieldTrigramIndexed
				? Boolean(searchIndex.isFieldTrigramIndexed(fieldName))
				: hasSearchIndex
			const hasRangeBucket = Boolean(rangeBuckets?.[fieldName])

			if (RANGE_OPERATORS.has(rawOp) || RANGE_OPERATORS.has(normOp)) {
				return !hasRangeBucket
			}
			if (SUBSTRING_OPERATORS.has(rawOp) || SUBSTRING_OPERATORS.has(normOp)) {
				if (!hasTrigramIndex) return true
				return isShortSubstringValue(fieldValue)
			}
			if (SET_OR_SUBSTRING_OPERATORS.has(rawOp) || SET_OR_SUBSTRING_OPERATORS.has(normOp)) {
				if (Array.isArray(fieldValue) || fieldValue instanceof Set) {
					return !hasSearchIndex
				}
				if (!hasTrigramIndex) return true
				return isShortSubstringValue(fieldValue)
			}
			if (!hasSearchIndex) {
				return true
			}
			if (EXACT_EQ_OPERATORS.has(rawOp) || EXACT_EQ_OPERATORS.has(normOp)) {
				return false
			}
			return true
		}

		if (typeof node.field === 'object' && !Array.isArray(node.field)) {
			const fieldMap = node.field as Record<string, unknown>
			return Object.keys(fieldMap).some((fieldName) => checkField(fieldName, fieldMap[fieldName]))
		}
		if (typeof node.field === 'string') {
			return checkField(node.field, nodeRecord.value)
		}
		return false
	}

	return inspectNode(filter)
}

/**
 * Extracts a single page slice from `rowMap`, filtering out sparse holes when present.
 */
export function slicePageRows<TRow>(
	rowMap: readonly TRow[],
	currentPage: number,
	pageSize: number,
	isSparse: boolean
): TRow[] {
	const sliced = pageSize <= 0
		? rowMap
		: rowMap.slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize)
	return isSparse ? sliced.filter(r => r !== undefined) : (sliced as TRow[])
}
