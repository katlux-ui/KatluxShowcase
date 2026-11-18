import type { IDataFilter } from '../../types'
import type { TRangeBucketConfig } from '../types'
import { EDataFilterOperator } from '../../types'
import { normalizeFilter } from '../../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../../utils/normalization'

export interface ISearchIndexOptions extends INormalizeOptions {
	minSearchLength?: number
	rangeBuckets?: Record<string, TRangeBucketConfig>
	shadowBuckets?: Record<string, TRangeBucketConfig>
	idKey?: string
	/**
	 * Whether to allow matching against unscoped legacy blind index tokens (without field domain separation).
	 * Defaults to false for security (prevents cross-field and equality-vs-trigram token collisions).
	 */
	allowLegacyUnscopedTokens?: boolean
	/**
	 * PBKDF2 iteration count for deriving the blind index HMAC key from string key material (default: 310,000 per OWASP).
	 * Edge/serverless runtimes such as Cloudflare Workers cap WebCrypto PBKDF2 at 100,000 iterations and require lowering this (e.g., 100_000).
	 */
	kdfIterations?: number
}

export interface ISearchIndexRowEntry {
	token: string
	trigrams: Set<string>
	bucket?: string
}

/**
 * Normalizes text for consistent deterministic blind indexing (lowercased, trimmed, NFKC normalized).
 * Delegates to the shared normalizeFilterValue primitive.
 */
export function normalizeIndexTerm(value: any, options?: INormalizeOptions): string {
	return normalizeFilterValue(value, options)
}

/**
 * Extracts 3-character trigrams from a string for substring search.
 */
export function extractTrigrams(value: any, options?: INormalizeOptions): string[] {
	const normalized = normalizeIndexTerm(value, options)
	if (!normalized) return []
	if (normalized.length <= 3) {
		return [normalized]
	}
	const trigrams = new Set<string>()
	for (let i = 0; i <= normalized.length - 3; i++) {
		trigrams.add(normalized.slice(i, i + 3))
	}
	return Array.from(trigrams)
}

export function invertFilterOperator(operator: any): any {
	const op = String(operator).toLowerCase().trim()
	switch (op) {
		case EDataFilterOperator.Equal:
		case '===':
		case 'eq':
			return EDataFilterOperator.NotEqual
		case EDataFilterOperator.NotEqual:
		case '!==':
		case 'ne':
			return EDataFilterOperator.Equal
		case EDataFilterOperator.GreaterThan:
		case 'gt':
			return EDataFilterOperator.LessThanOrEqual
		case EDataFilterOperator.GreaterThanOrEqual:
		case 'gte':
			return EDataFilterOperator.LessThan
		case EDataFilterOperator.LessThan:
		case 'lt':
			return EDataFilterOperator.GreaterThanOrEqual
		case EDataFilterOperator.LessThanOrEqual:
		case 'lte':
			return EDataFilterOperator.GreaterThan
		case EDataFilterOperator.In:
		case 'in':
			return EDataFilterOperator.NotIn
		case EDataFilterOperator.NotIn:
		case 'nin':
		case 'notIn':
			return EDataFilterOperator.In
		default:
			return operator
	}
}

export function negateFilterNode(filter: IDataFilter): IDataFilter {
	if (!filter || typeof filter !== 'object') return filter
	const op = filter.operator

	if (op === EDataFilterOperator.Nor) {
		return { ...filter, operator: EDataFilterOperator.Or }
	}
	if (op === EDataFilterOperator.Nand) {
		return { ...filter, operator: EDataFilterOperator.And }
	}
	if (op === EDataFilterOperator.And) {
		const children = Array.isArray(filter.field)
			? filter.field.map(sf => negateFilterNode(sf))
			: filter.field
		return { ...filter, operator: EDataFilterOperator.Or, field: children }
	}
	if (op === EDataFilterOperator.Or) {
		const children = Array.isArray(filter.field)
			? filter.field.map(sf => negateFilterNode(sf))
			: filter.field
		return { ...filter, operator: EDataFilterOperator.And, field: children }
	}

	return { ...filter, operator: invertFilterOperator(op) }
}

/** Check whether all required trigram tokens exist in the indexed entry (with optional legacy fallback). */
export function trigramsMatchEntry(
	entryTrigrams: Set<string>,
	primaryTrigrams: Set<string>,
	legacyTrigrams?: Set<string>
): boolean {
	let matched = true
	for (const tok of primaryTrigrams) {
		if (!entryTrigrams.has(tok)) {
			matched = false
			break
		}
	}
	if (matched) return true
	if (!legacyTrigrams) return false

	for (const tok of legacyTrigrams) {
		if (!entryTrigrams.has(tok)) {
			return false
		}
	}
	return true
}

/**
 * Pure predicate checking whether an active filter requires post-decryption verification
 * (e.g. substring/trigram queries, short queries, range buckets, or unindexed fields).
 */
export function filterRequiresPostVerification(
	filter: IDataFilter | any,
	options: ISearchIndexOptions,
	indexedFields: Set<string>,
	minSearchLength: number
): boolean {
	if (!filter || filter.active === false) return false
	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return false

	const op = norm.operator
	const isCompound =
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor

	if (isCompound) {
		const subFilters: IDataFilter[] = Array.isArray(norm.field)
			? (norm.field as IDataFilter[])
			: (typeof norm.field === 'object' && norm.field !== null ? Object.values(norm.field as Record<string, any>) : [])
		return subFilters.some(sf => filterRequiresPostVerification(sf, options, indexedFields, minSearchLength))
	}

	const fields = typeof norm.field === 'object' && norm.field !== null
		? (Array.isArray(norm.field) ? [] : Object.entries(norm.field))
		: []

	if (fields.length === 0) return true

	for (const [key, filterValue] of fields) {
		const bucketConfig = options.rangeBuckets?.[key] || (options as any)?.shadowBuckets?.[key]
		const isRangeOp =
			op === EDataFilterOperator.GreaterThan ||
			op === EDataFilterOperator.GreaterThanOrEqual ||
			op === EDataFilterOperator.LessThan ||
			op === EDataFilterOperator.LessThanOrEqual ||
			op === EDataFilterOperator.Between

		if (bucketConfig && (isRangeOp || op === EDataFilterOperator.Equal || op === EDataFilterOperator.In)) {
			return true
		}

		if (
			op === EDataFilterOperator.Contains ||
			op === EDataFilterOperator.Like ||
			(op as any) === 'contains' ||
			(op as any) === 'like'
		) {
			return true
		}

		if (
			(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn || (op as any) === 'in' || (op as any) === 'notIn') &&
			!(Array.isArray(filterValue) || filterValue instanceof Set)
		) {
			return true
		}

		if (typeof filterValue === 'string') {
			const normQuery = normalizeIndexTerm(filterValue, options)
			if (normQuery.length < minSearchLength) return true
		}

		const isExplicitlyIndexed = indexedFields.size > 0 && indexedFields.has(key)
		if (!isExplicitlyIndexed && indexedFields.size > 0) return true

		if (
			op !== EDataFilterOperator.Equal &&
			op !== EDataFilterOperator.NotEqual &&
			op !== EDataFilterOperator.In &&
			op !== EDataFilterOperator.NotIn
		) {
			return true
		}
	}

	return false
}

