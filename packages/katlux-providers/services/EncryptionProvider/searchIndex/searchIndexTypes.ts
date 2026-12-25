import type {
	ISearchIndexOptions,
	ISearchIndexRowEntry,
	ISearchIndexCompactEntry,
	ISearchIndexEvalContext,
	ISearchFilterNotNode,
	ISearchFilterCompoundNode,
	TSearchFilterNode
} from '../../types'
import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR } from '../../types'
import { normalizeFilter } from '../../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../../utils/normalization'

export {
	SEARCH_FILTER_NOT_OPERATOR,
	type ISearchIndexOptions,
	type ISearchIndexRowEntry,
	type ISearchIndexCompactEntry,
	type ISearchIndexEvalContext,
	type ISearchFilterNotNode,
	type ISearchFilterCompoundNode,
	type TSearchFilterNode
}

interface IFilterNodeLike {
	operator?: string
	field?: unknown
	active?: boolean
}

function isNestedFilterObject(val: unknown): boolean {
	return Boolean(
		val &&
		typeof val === 'object' &&
		!Array.isArray(val) &&
		('operator' in val || 'and' in val || 'or' in val || 'nand' in val || 'nor' in val || 'not' in val)
	)
}

/** Default minimum post-normalization query length for trigram substring search. */
export const DEFAULT_MIN_SEARCH_LENGTH = 3

/**
 * Resolves the effective minimum post-normalization character length for trigram substring search.
 * Because trigrams are 3-character n-grams, the effective floor is always at least 3; finite values > 3
 * raise the threshold (floored to an integer).
 */
export function resolveEffectiveMinSearchLength(minSearchLength?: number): number {
	return typeof minSearchLength === 'number' && Number.isFinite(minSearchLength) && minSearchLength > DEFAULT_MIN_SEARCH_LENGTH
		? Math.floor(minSearchLength)
		: DEFAULT_MIN_SEARCH_LENGTH
}

/**
 * Normalizes text for consistent deterministic blind indexing (lowercased, trimmed, NFKC normalized).
 * Delegates to the shared normalizeFilterValue primitive.
 */
export function normalizeIndexTerm(value: unknown, options?: INormalizeOptions): string {
	return normalizeFilterValue(value, options)
}

/**
 * Extracts 3-character trigrams from a string for substring search.
 */
export function extractTrigrams(value: unknown, options?: INormalizeOptions): string[] {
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

/**
 * Returns the exact logical complement of an operator if one exists in EDataFilterOperator,
 * or null for operators without an exact inverse (e.g. contains, like, between, unknown).
 */
export function invertFilterOperator(operator: unknown): EDataFilterOperator | null {
	if (operator === null || operator === undefined) return null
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
		case 'notin':
			return EDataFilterOperator.In
		case EDataFilterOperator.And:
			return EDataFilterOperator.Nand
		case EDataFilterOperator.Nand:
			return EDataFilterOperator.And
		case EDataFilterOperator.Or:
			return EDataFilterOperator.Nor
		case EDataFilterOperator.Nor:
			return EDataFilterOperator.Or
		default:
			return null
	}
}

/**
 * Negates a filter AST node using De Morgan's Laws for compound nodes,
 * exact operator inversion when available, and explicit NOT wrapping otherwise.
 */
export function negateFilterNode(filter: TSearchFilterNode | unknown): TSearchFilterNode {
	if (!filter || typeof filter !== 'object') return filter as TSearchFilterNode

	const filterObj = filter as IFilterNodeLike
	const wasInactive = filterObj.active === false
	let target: IFilterNodeLike = filterObj
	if (!target.operator) {
		const normalized = normalizeFilter({ ...target, active: true })
		if (!normalized) {
			return { operator: SEARCH_FILTER_NOT_OPERATOR, field: filter as TSearchFilterNode, active: !wasInactive }
		}
		target = wasInactive ? { ...normalized, active: false } : normalized
	}

	const op = target.operator
	const normOp = typeof op === 'string' ? op.toLowerCase().trim() : op

	if (normOp === SEARCH_FILTER_NOT_OPERATOR) {
		if (target.field && typeof target.field === 'object') {
			const inner = target.field as TSearchFilterNode
			return wasInactive ? { ...inner, active: false } : inner
		}
		return target as TSearchFilterNode
	}

	if (isNestedFilterObject(target.field)) {
		return negateFilterNode(target.field)
	}

	if (op === EDataFilterOperator.Nor || normOp === 'nor') {
		return { ...target, operator: EDataFilterOperator.Or } as TSearchFilterNode
	}
	if (op === EDataFilterOperator.Nand || normOp === 'nand') {
		return { ...target, operator: EDataFilterOperator.And } as TSearchFilterNode
	}
	if (op === EDataFilterOperator.And || normOp === 'and' || op === EDataFilterOperator.Or || normOp === 'or') {
		const isAnd = op === EDataFilterOperator.And || normOp === 'and'
		const children: unknown[] = Array.isArray(target.field)
			? target.field
			: (target.field && typeof target.field === 'object' ? Object.values(target.field) : [])
		if (children.length === 0) {
			// Empty And/Or both evaluate to true in filterLogic; empty Or cannot represent false, so wrap in NOT.
			return {
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: target as TSearchFilterNode,
				active: target.active !== false
			}
		}
		return {
			...target,
			operator: isAnd ? EDataFilterOperator.Or : EDataFilterOperator.And,
			field: children.map(sf => negateFilterNode(sf))
		} as TSearchFilterNode
	}

	const fieldObj = target.field as Record<string, unknown> | undefined
	if (fieldObj && typeof fieldObj === 'object' && !Array.isArray(fieldObj)) {
		const keys = Object.keys(fieldObj)
		if (keys.length > 1) {
			return {
				operator: EDataFilterOperator.Or,
				field: keys.map(k => negateFilterNode({
					operator: op,
					field: { [k]: fieldObj[k] },
					active: true
				})),
				active: target.active !== false
			}
		}
	}

	const inverted = invertFilterOperator(op)
	if (inverted !== null) {
		return { ...target, operator: inverted } as TSearchFilterNode
	}

	return {
		operator: SEARCH_FILTER_NOT_OPERATOR,
		field: target as TSearchFilterNode,
		active: target.active !== false
	}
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

/** Pre-compiled sorted uint32 trigram token ID list for zero-allocation row matching. */
export interface ICompiledTrigramIdMatcher {
	ids: Uint32Array
	hasUnseen: boolean
}

/** Resolves a Set of hex trigram tokens into a sorted Uint32Array of interned token IDs. */
export function compileTrigramIdMatcher(
	tokens: Set<string>,
	getTokenId: (token: string) => number
): ICompiledTrigramIdMatcher {
	if (tokens.size === 0) {
		return { ids: new Uint32Array(0), hasUnseen: false }
	}
	const raw = new Uint32Array(tokens.size)
	let i = 0
	for (const tok of tokens) {
		const id = getTokenId(tok)
		if (id <= 0) {
			return { ids: new Uint32Array(0), hasUnseen: true }
		}
		raw[i++] = id
	}
	raw.sort()
	let write = 1
	for (let j = 1; j < raw.length; j++) {
		if (raw[j] !== raw[write - 1]) {
			raw[write++] = raw[j]
		}
	}
	return {
		ids: write === raw.length ? raw : raw.slice(0, write),
		hasUnseen: false
	}
}

function containsAllSortedUint32(haystack: Uint32Array | undefined, needles: Uint32Array): boolean {
	const nLen = needles.length
	if (nLen === 0) return true
	if (!haystack || haystack.length < nLen) return false
	const hLen = haystack.length
	let lo = 0
	for (let i = 0; i < nLen; i++) {
		const target = needles[i]
		if (hLen - lo < nLen - i) return false
		let hi = hLen - 1
		let found = false
		while (lo <= hi) {
			const mid = (lo + hi) >>> 1
			const v = haystack[mid]
			if (v === target) {
				lo = mid + 1
				found = true
				break
			}
			if (v < target) lo = mid + 1
			else hi = mid - 1
		}
		if (!found) return false
	}
	return true
}

/** Check whether all compiled trigram IDs exist in a compact sorted Uint32Array entry (with optional legacy fallback). */
export function compactTrigramsMatchEntry(
	entryTrigramIds: Uint32Array | undefined,
	primary: ICompiledTrigramIdMatcher,
	legacy?: ICompiledTrigramIdMatcher
): boolean {
	if (!primary.hasUnseen && containsAllSortedUint32(entryTrigramIds, primary.ids)) {
		return true
	}
	if (!legacy || legacy.hasUnseen) {
		return false
	}
	return containsAllSortedUint32(entryTrigramIds, legacy.ids)
}

/**
 * Pure predicate checking whether an active filter requires post-decryption verification
 * (e.g. substring/trigram queries, short queries, range buckets, or unindexed fields).
 */
export function filterRequiresPostVerification(
	filter: unknown,
	options: ISearchIndexOptions,
	indexedFields: Set<string>,
	minSearchLength: number,
	isFieldBlindIndexed?: (field: string) => boolean
): boolean {
	if (!filter || typeof filter !== 'object' || (filter as IFilterNodeLike).active === false) return false
	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return false

	const op = norm.operator
	const normOp = typeof op === 'string' ? op.toLowerCase().trim() : op

	if (normOp === SEARCH_FILTER_NOT_OPERATOR) {
		return filterRequiresPostVerification(norm.field, options, indexedFields, minSearchLength, isFieldBlindIndexed)
	}

	const isCompound =
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor

	if (isCompound) {
		const subFilters: unknown[] = Array.isArray(norm.field)
			? norm.field
			: (typeof norm.field === 'object' && norm.field !== null ? Object.values(norm.field as Record<string, unknown>) : [])
		return subFilters.some(sf => filterRequiresPostVerification(sf, options, indexedFields, minSearchLength, isFieldBlindIndexed))
	}

	const fields = typeof norm.field === 'object' && norm.field !== null
		? (Array.isArray(norm.field) ? [] : Object.entries(norm.field))
		: []

	if (fields.length === 0) return true

	for (const [key, filterValue] of fields) {
		const bucketConfig = options.rangeBuckets?.[key] || options.shadowBuckets?.[key]
		const isRangeOp =
			op === EDataFilterOperator.GreaterThan ||
			op === EDataFilterOperator.GreaterThanOrEqual ||
			op === EDataFilterOperator.LessThan ||
			op === EDataFilterOperator.LessThanOrEqual ||
			op === EDataFilterOperator.Between ||
			normOp === 'gt' ||
			normOp === 'gte' ||
			normOp === 'lt' ||
			normOp === 'lte' ||
			normOp === 'between'

		const isExactEq =
			op === EDataFilterOperator.Equal ||
			op === EDataFilterOperator.NotEqual ||
			normOp === '===' ||
			normOp === 'eq' ||
			normOp === '!==' ||
			normOp === 'ne'

		const isInOp =
			op === EDataFilterOperator.In ||
			op === EDataFilterOperator.NotIn ||
			normOp === 'in' ||
			normOp === 'nin' ||
			normOp === 'notin'

		if (bucketConfig && (isRangeOp || isExactEq || isInOp)) {
			return true
		}

		if (
			op === EDataFilterOperator.Contains ||
			op === EDataFilterOperator.Like ||
			normOp === 'contains' ||
			normOp === 'like'
		) {
			return true
		}

		if (isInOp) {
			if (!(Array.isArray(filterValue) || filterValue instanceof Set)) {
				return true
			}
			const items = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
			if (items.some(v => v === null || v === undefined || normalizeIndexTerm(v, options) === '')) {
				return true
			}
		}

		if (filterValue === null || filterValue === undefined) {
			return true
		}

		if (typeof filterValue === 'string') {
			const normQuery = normalizeIndexTerm(filterValue, options)
			if (normQuery.length < resolveEffectiveMinSearchLength(minSearchLength)) return true
		}

		const isExplicitlyIndexed = indexedFields.size > 0 && indexedFields.has(key)
		if (!isExplicitlyIndexed && indexedFields.size > 0) return true
		if ((isExactEq || isInOp) && isFieldBlindIndexed && !isFieldBlindIndexed(key)) return true

		if (!isExactEq && !isInOp) {
			return true
		}
	}

	return false
}

