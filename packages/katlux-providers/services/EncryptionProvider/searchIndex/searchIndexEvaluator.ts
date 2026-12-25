import type { ISearchIndexEvalContext, TDataRow, TRangeBucketConfig } from '../../types'
import { EDataFilterOperator } from '../../types'
import type { INormalizeOptions } from '../../utils/normalization'
import { isEncryptedPayload, applyOperator, normalizeFilter, compareValues } from '../../utils/filterLogic'
import {
	getRangeBucketRange,
	isIntervalMatchingOperator,
	isIntervalFullyMatchingOperator,
	parseDateValue,
	parseNumericValue
} from '../rangeBucketing'
import {
	SEARCH_FILTER_NOT_OPERATOR,
	type TSearchFilterNode,
	normalizeIndexTerm,
	resolveEffectiveMinSearchLength,
	negateFilterNode,
	trigramsMatchEntry,
	compileTrigramIdMatcher,
	compactTrigramsMatchEntry
} from './searchIndexTypes'

/**
 * Tri-state stage-1 evaluation result:
 * - `true`: definitely matches plaintext predicate
 * - `false`: definitely does not match plaintext predicate (safe to prune)
 * - `'maybe'`: candidate superset match; must be kept for stage-2 verification
 */
export type TSearchTriState = boolean | 'maybe'

type TTriStateRowEvaluator = (row: TDataRow) => TSearchTriState

type TIndexedRowEvaluator = TTriStateRowEvaluator & { isIndexed?: boolean }

type TIndexedBooleanEvaluator = ((row: unknown) => boolean) & { isIndexed?: boolean }

function triNot(value: TSearchTriState): TSearchTriState {
	if (value === 'maybe') return 'maybe'
	return !value
}

function triAnd(evaluators: TTriStateRowEvaluator[], row: TDataRow): TSearchTriState {
	let hasMaybe = false
	for (const ev of evaluators) {
		const res = ev(row)
		if (res === false) return false
		if (res === 'maybe') hasMaybe = true
	}
	return hasMaybe ? 'maybe' : true
}

function triOr(evaluators: TTriStateRowEvaluator[], row: TDataRow): TSearchTriState {
	let hasMaybe = false
	for (const ev of evaluators) {
		const res = ev(row)
		if (res === true) return true
		if (res === 'maybe') hasMaybe = true
	}
	return hasMaybe ? 'maybe' : false
}

function normalizeOperator(operator: unknown): string {
	if (typeof operator !== 'string') return String(operator ?? '')
	const op = operator.toLowerCase().trim()
	switch (op) {
		case '===':
		case 'eq':
		case EDataFilterOperator.Equal:
			return EDataFilterOperator.Equal
		case '!==':
		case 'ne':
		case EDataFilterOperator.NotEqual:
			return EDataFilterOperator.NotEqual
		case 'gt':
		case EDataFilterOperator.GreaterThan:
			return EDataFilterOperator.GreaterThan
		case 'gte':
		case EDataFilterOperator.GreaterThanOrEqual:
			return EDataFilterOperator.GreaterThanOrEqual
		case 'lt':
		case EDataFilterOperator.LessThan:
			return EDataFilterOperator.LessThan
		case 'lte':
		case EDataFilterOperator.LessThanOrEqual:
			return EDataFilterOperator.LessThanOrEqual
		case 'in':
		case EDataFilterOperator.In:
			return EDataFilterOperator.In
		case 'nin':
		case 'notin':
		case EDataFilterOperator.NotIn:
			return EDataFilterOperator.NotIn
		case 'contains':
		case EDataFilterOperator.Contains:
			return EDataFilterOperator.Contains
		case 'like':
		case EDataFilterOperator.Like:
			return EDataFilterOperator.Like
		case 'between':
		case EDataFilterOperator.Between:
			return EDataFilterOperator.Between
		case 'and':
		case EDataFilterOperator.And:
			return EDataFilterOperator.And
		case 'or':
		case EDataFilterOperator.Or:
			return EDataFilterOperator.Or
		case 'nand':
		case EDataFilterOperator.Nand:
			return EDataFilterOperator.Nand
		case 'nor':
		case EDataFilterOperator.Nor:
			return EDataFilterOperator.Nor
		case SEARCH_FILTER_NOT_OPERATOR:
			return SEARCH_FILTER_NOT_OPERATOR
		default:
			return operator
	}
}

function isRangeOperator(op: string): boolean {
	return (
		op === EDataFilterOperator.GreaterThan ||
		op === EDataFilterOperator.GreaterThanOrEqual ||
		op === EDataFilterOperator.LessThan ||
		op === EDataFilterOperator.LessThanOrEqual ||
		op === EDataFilterOperator.Between
	)
}

function isNotInOperator(op: string): boolean {
	return op === EDataFilterOperator.NotIn
}

function isContainsLikeOperator(op: string): boolean {
	return op === EDataFilterOperator.Contains || op === EDataFilterOperator.Like
}

function isBlindIndexOperator(op: string): boolean {
	return (
		op === EDataFilterOperator.Equal ||
		op === EDataFilterOperator.NotEqual ||
		op === EDataFilterOperator.In ||
		op === EDataFilterOperator.NotIn ||
		op === EDataFilterOperator.Contains ||
		op === EDataFilterOperator.Like
	)
}

function isCanonicalNonInvertedBetween(filterValue: unknown, isDate: boolean, options?: INormalizeOptions): boolean {
	let minVal: unknown
	let maxVal: unknown
	if (Array.isArray(filterValue)) {
		const [a, b] = filterValue
		minVal = a
		maxVal = b
	} else if (filterValue && typeof filterValue === 'object') {
		const fv = filterValue as { min?: unknown; from?: unknown; start?: unknown; max?: unknown; to?: unknown; end?: unknown }
		minVal = fv.min ?? fv.from ?? fv.start
		maxVal = fv.max ?? fv.to ?? fv.end
	} else {
		return false
	}
	if (minVal === null || minVal === undefined || maxVal === null || maxVal === undefined) {
		return false
	}
	if (isDate) {
		const dMin = parseDateValue(minVal)?.getTime()
		const dMax = parseDateValue(maxVal)?.getTime()
		return dMin !== undefined && dMax !== undefined && dMin <= dMax
	}
	const nMin = parseNumericValue(minVal)
	const nMax = parseNumericValue(maxVal)
	if (nMin !== null && nMax !== null) {
		return nMin <= nMax
	}
	return compareValues(minVal, maxVal, options) <= 0
}

function isNestedFilterWrapper(field: unknown): boolean {
	return Boolean(
		field &&
		typeof field === 'object' &&
		!Array.isArray(field) &&
		(
			'operator' in field ||
			'and' in field ||
			'or' in field ||
			'nand' in field ||
			'nor' in field ||
			'not' in field
		)
	)
}

function extractActiveCompoundChildren(field: unknown): TSearchFilterNode[] {
	const raw: unknown[] = Array.isArray(field)
		? field
		: (field && typeof field === 'object' ? Object.values(field) : [])
	return raw.filter((sf): sf is TSearchFilterNode => Boolean(sf && typeof sf === 'object' && (sf as { active?: unknown }).active !== false))
}

/**
 * Evaluates a single field condition against an indexed row entry (stage-1 async check).
 */
export async function evaluateSearchField(
	ctx: ISearchIndexEvalContext,
	operator: string,
	row: TDataRow,
	field: string,
	filterValue: unknown
): Promise<boolean | null> {
	const normOp = normalizeOperator(operator)
	const compact = ctx.getCompactEntry ? ctx.getCompactEntry(row, field) : undefined
	const entry = compact ? undefined : (ctx.getCompactEntry ? undefined : ctx.getEntry(row, field))
	if (!compact && !entry) return null

	const rawVal = ctx.getRowFieldValue(row, field)
	const hasPlaintext = rawVal !== undefined && !isEncryptedPayload(rawVal)

	const rangeBuckets = ctx.options.rangeBuckets || ctx.options.shadowBuckets
	const bucketConfig = rangeBuckets?.[field]
	if (bucketConfig && isRangeOperator(normOp)) {
		if (hasPlaintext) {
			return applyOperator(normOp, rawVal, filterValue, ctx.options)
		}
		const eligible = ctx.resolveBucketsForRange(normOp, filterValue, bucketConfig, ctx.getBucketsForField(field), field)
		const bucket = compact ? compact.bucket : entry!.bucket
		if (bucket !== undefined) return eligible.has(bucket)
		const precomputed = row[`${field}_bucket`] ?? row[`${field}_bkt`]
		if (precomputed !== undefined) return eligible.has(String(precomputed))
		return true
	}

	if (normOp === EDataFilterOperator.Equal || normOp === EDataFilterOperator.NotEqual) {
		if (hasPlaintext) {
			return applyOperator(normOp, rawVal, filterValue, ctx.options)
		}
		if (compact?.bidxSchemeError) {
			throw compact.bidxSchemeError
		}
		const expectEqual = normOp === EDataFilterOperator.Equal
		const hasEntryToken = compact ? compact.tokenId > 0 : Boolean(entry!.token)
		if (filterValue === null || filterValue === undefined) {
			if (hasEntryToken) return !expectEqual
			return true
		}
		const queryToken = await ctx.computeToken(filterValue, field)
		if (!hasEntryToken || !queryToken) return true
		if (compact && ctx.getTokenId) {
			const queryTokenId = ctx.getTokenId(queryToken)
			if (queryTokenId > 0 && compact.tokenId === queryTokenId) return expectEqual
			if (ctx.options.allowLegacyUnscopedTokens) {
				const legacyToken = await ctx.computeToken(filterValue)
				const legacyTokenId = legacyToken ? ctx.getTokenId(legacyToken) : 0
				const isMatch = legacyTokenId > 0 && compact.tokenId === legacyTokenId
				return expectEqual ? isMatch : !isMatch
			}
			return !expectEqual
		}
		const entryToken = entry!.token
		if (entryToken === queryToken) return expectEqual
		if (ctx.options.allowLegacyUnscopedTokens) {
			const legacyToken = await ctx.computeToken(filterValue)
			return expectEqual ? entryToken === legacyToken : entryToken !== legacyToken
		}
		return !expectEqual
	}

	if (normOp === EDataFilterOperator.In || isNotInOperator(normOp)) {
		if (hasPlaintext) {
			return applyOperator(normOp, rawVal, filterValue, ctx.options)
		}
		const isIn = normOp === EDataFilterOperator.In
		const hasEntryToken = compact ? compact.tokenId > 0 : Boolean(entry!.token)
		if (Array.isArray(filterValue) || filterValue instanceof Set) {
			if (compact?.bidxSchemeError) {
				throw compact.bidxSchemeError
			}
			if (!hasEntryToken) return true
			const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
			if (compact && ctx.getTokenId) {
				for (const val of values) {
					const queryToken = await ctx.computeToken(val, field)
					if (queryToken) {
						const queryTokenId = ctx.getTokenId(queryToken)
						if (queryTokenId > 0 && compact.tokenId === queryTokenId) return isIn
					}
					if (ctx.options.allowLegacyUnscopedTokens) {
						const legacyToken = await ctx.computeToken(val)
						if (legacyToken) {
							const legacyTokenId = ctx.getTokenId(legacyToken)
							if (legacyTokenId > 0 && compact.tokenId === legacyTokenId) return isIn
						}
					}
				}
				return !isIn
			}
			const entryToken = entry!.token
			for (const val of values) {
				const queryToken = await ctx.computeToken(val, field)
				if (queryToken && entryToken === queryToken) return isIn
				if (ctx.options.allowLegacyUnscopedTokens) {
					const legacyToken = await ctx.computeToken(val)
					if (legacyToken && entryToken === legacyToken) return isIn
				}
			}
			return !isIn
		}

		if (filterValue === null || filterValue === undefined) {
			return !isIn
		}
		if (filterValue === '') {
			return isIn
		}
		if (typeof filterValue !== 'string') {
			return true
		}

		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery || normQuery.length < resolveEffectiveMinSearchLength(ctx.minSearchLength)) {
			if (compact?.trigramSchemeError) {
				throw compact.trigramSchemeError
			}
			return true
		}

		if (compact?.trigramSchemeError) {
			throw compact.trigramSchemeError
		}

		const queryTrigramTokens = await ctx.computeTrigramTokens(filterValue, field)
		if (queryTrigramTokens.size === 0) return true
		const hasTrigrams = compact ? Boolean(compact.trigramIds && compact.trigramIds.length > 0) : entry!.trigrams.size > 0
		const entryBucket = compact ? compact.bucket : entry!.bucket
		if (!hasTrigrams && !hasEntryToken && entryBucket !== undefined) return true
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined
		const matched = (compact && ctx.getTokenId)
			? compactTrigramsMatchEntry(
				compact.trigramIds,
				compileTrigramIdMatcher(queryTrigramTokens, ctx.getTokenId),
				legacyTrigrams ? compileTrigramIdMatcher(legacyTrigrams, ctx.getTokenId) : undefined
			)
			: trigramsMatchEntry(entry!.trigrams, queryTrigramTokens, legacyTrigrams)
		if (!matched) {
			return !isIn
		}
		// Trigrams are a candidate superset: undecrypted matches must stay candidates for both `in` and `nin`.
		return true
	}

	if (isContainsLikeOperator(normOp)) {
		if (hasPlaintext) {
			return applyOperator(normOp, rawVal, filterValue, ctx.options)
		}
		if (compact?.trigramSchemeError) {
			throw compact.trigramSchemeError
		}
		if (filterValue === null || filterValue === undefined || filterValue === '') {
			return true
		}
		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery || normQuery.length < resolveEffectiveMinSearchLength(ctx.minSearchLength)) {
			return true
		}

		const queryTrigramTokens = await ctx.computeTrigramTokens(filterValue, field)
		if (queryTrigramTokens.size === 0) return true
		const hasEntryToken = compact ? compact.tokenId > 0 : Boolean(entry!.token)
		const hasTrigrams = compact ? Boolean(compact.trigramIds && compact.trigramIds.length > 0) : entry!.trigrams.size > 0
		const entryBucket = compact ? compact.bucket : entry!.bucket
		if (!hasTrigrams && !hasEntryToken && entryBucket !== undefined) return true
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined
		if (compact && ctx.getTokenId) {
			return compactTrigramsMatchEntry(
				compact.trigramIds,
				compileTrigramIdMatcher(queryTrigramTokens, ctx.getTokenId),
				legacyTrigrams ? compileTrigramIdMatcher(legacyTrigrams, ctx.getTokenId) : undefined
			)
		}
		return trigramsMatchEntry(entry!.trigrams, queryTrigramTokens, legacyTrigrams)
	}

	return null
}

function evaluatePlaintextOrMissing(
	ctx: ISearchIndexEvalContext,
	op: string,
	row: TDataRow,
	key: string,
	filterValue: unknown
): TSearchTriState | undefined {
	const rawVal = ctx.getRowFieldValue(row, key)
	if (rawVal !== undefined && !isEncryptedPayload(rawVal)) {
		return applyOperator(op, rawVal, filterValue, ctx.options)
	}
	const rowData = row?.data && typeof row.data === 'object' ? (row.data as Record<string, unknown>) : undefined
	const rawField = row?.[key] !== undefined ? row[key] : rowData?.[key]
	if (isEncryptedPayload(rawVal) || isEncryptedPayload(rawField)) {
		return undefined
	}
	const entry = ctx.getCompactEntry ? ctx.getCompactEntry(row, key) : ctx.getEntry(row, key)
	if (!entry) {
		return applyOperator(op, undefined, filterValue, ctx.options)
	}
	return undefined
}

async function buildSingleContainsCheck(
	ctx: ISearchIndexEvalContext,
	op: string,
	key: string,
	itemValue: unknown
): Promise<TTriStateRowEvaluator> {
	if (itemValue === null || itemValue === undefined || itemValue === '') {
		return () => true
	}

	const normQuery = normalizeIndexTerm(itemValue, ctx.options)
	if (!normQuery || normQuery.length < resolveEffectiveMinSearchLength(ctx.minSearchLength)) {
		return (row: TDataRow) => {
			const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, itemValue)
			return resolved !== undefined ? resolved : 'maybe'
		}
	}

	const queryTrigrams = await ctx.computeTrigramTokens(itemValue, key)
	const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
		? await ctx.computeTrigramTokens(itemValue)
		: undefined

	if (ctx.getCompactEntry && ctx.getTokenId) {
		const primaryCompiled = compileTrigramIdMatcher(queryTrigrams, ctx.getTokenId)
		const legacyCompiled = legacyTrigrams ? compileTrigramIdMatcher(legacyTrigrams, ctx.getTokenId) : undefined
		const getCompactEntry = ctx.getCompactEntry
		return (row: TDataRow) => {
			const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, itemValue)
			if (resolved !== undefined) return resolved

			const compact = getCompactEntry(row, key)
			if (compact?.trigramSchemeError) throw compact.trigramSchemeError
			if (!compact || queryTrigrams.size === 0) return 'maybe'
			if ((!compact.trigramIds || compact.trigramIds.length === 0) && compact.tokenId === 0 && compact.bucket !== undefined) {
				return 'maybe'
			}
			if (!compactTrigramsMatchEntry(compact.trigramIds, primaryCompiled, legacyCompiled)) {
				return false
			}
			return 'maybe'
		}
	}

	return (row: TDataRow) => {
		const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, itemValue)
		if (resolved !== undefined) return resolved

		const entry = ctx.getEntry(row, key)
		if (!entry || queryTrigrams.size === 0) return 'maybe'
		if (entry.trigrams.size === 0 && !entry.token && entry.bucket !== undefined) return 'maybe'
		if (!trigramsMatchEntry(entry.trigrams, queryTrigrams, legacyTrigrams)) {
			return false
		}
		return 'maybe'
	}
}

async function buildBlindIndexCheck(
	ctx: ISearchIndexEvalContext,
	op: string,
	key: string,
	filterValue: unknown
): Promise<TTriStateRowEvaluator> {
	if (op === EDataFilterOperator.Equal || op === EDataFilterOperator.NotEqual) {
		const expectEqual = op === EDataFilterOperator.Equal
		if (filterValue === null || filterValue === undefined) {
			if (ctx.getCompactEntry) {
				const getCompactEntry = ctx.getCompactEntry
				return (row: TDataRow) => {
					const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
					if (resolved !== undefined) return resolved

					const compact = getCompactEntry(row, key)
					if (compact?.bidxSchemeError) throw compact.bidxSchemeError
					if (compact && compact.tokenId > 0) {
						return !expectEqual
					}
					return 'maybe'
				}
			}
			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				if (resolved !== undefined) return resolved

				const entry = ctx.getEntry(row, key)
				if (entry?.token) {
					return !expectEqual
				}
				return 'maybe'
			}
		}
		const queryToken = await ctx.computeToken(filterValue, key)
		const legacyToken = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeToken(filterValue)
			: undefined

		if (ctx.getCompactEntry && ctx.getTokenId) {
			const queryTokenId = queryToken ? ctx.getTokenId(queryToken) : 0
			const legacyTokenId = legacyToken !== undefined ? ctx.getTokenId(legacyToken) : undefined
			const getCompactEntry = ctx.getCompactEntry
			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				if (resolved !== undefined) return resolved

				const compact = getCompactEntry(row, key)
				if (compact?.bidxSchemeError) throw compact.bidxSchemeError
				if (!compact || !queryToken) {
					return 'maybe'
				}
				if (compact.tokenId === 0) {
					if (compact.bucket !== undefined) return 'maybe'
					return !expectEqual
				}
				const isMatch = (queryTokenId > 0 && compact.tokenId === queryTokenId) ||
					(legacyTokenId !== undefined && legacyTokenId > 0 && compact.tokenId === legacyTokenId)
				return expectEqual ? isMatch : !isMatch
			}
		}

		return (row: TDataRow) => {
			const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
			if (resolved !== undefined) return resolved

			const entry = ctx.getEntry(row, key)
			if (!entry || !queryToken) {
				return 'maybe'
			}
			if (!entry.token) {
				// Bucket-only entries have no equality token; empty-string entries with no bucket cannot match a non-empty token.
				if (entry.bucket !== undefined) return 'maybe'
				return !expectEqual
			}
			const isMatch = entry.token === queryToken || (legacyToken !== undefined && entry.token === legacyToken)
			return expectEqual ? isMatch : !isMatch
		}
	}

	if (op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) {
		const isIn = op === EDataFilterOperator.In
		if (Array.isArray(filterValue) || filterValue instanceof Set) {
			const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
			const tokens = await Promise.all(values.map(v => ctx.computeToken(v, key)))
			const legacyTokens = ctx.options.allowLegacyUnscopedTokens
				? await Promise.all(values.map(v => ctx.computeToken(v)))
				: []
			const hasEmptyNormalizedTarget = values.some(
				v => v === null || v === undefined || normalizeIndexTerm(v, ctx.options) === ''
			)

			if (ctx.getCompactEntry && ctx.getTokenId) {
				const tokenIdSet = new Set<number>()
				for (const tok of tokens) {
					if (tok) {
						const id = ctx.getTokenId(tok)
						if (id > 0) tokenIdSet.add(id)
					}
				}
				for (const tok of legacyTokens) {
					if (tok) {
						const id = ctx.getTokenId(tok)
						if (id > 0) tokenIdSet.add(id)
					}
				}
				const getCompactEntry = ctx.getCompactEntry
				return (row: TDataRow) => {
					const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
					if (resolved !== undefined) return resolved

					const compact = getCompactEntry(row, key)
					if (compact?.bidxSchemeError) throw compact.bidxSchemeError
					if (!compact) return 'maybe'
					if (compact.tokenId === 0) {
						if (values.length === 0) return !isIn
						if (compact.bucket !== undefined || hasEmptyNormalizedTarget) return 'maybe'
						return !isIn
					}
					const has = tokenIdSet.has(compact.tokenId)
					return isIn ? has : !has
				}
			}

			const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))

			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				if (resolved !== undefined) return resolved

				const entry = ctx.getEntry(row, key)
				if (!entry) return 'maybe'
				if (!entry.token) {
					if (values.length === 0) return !isIn
					if (entry.bucket !== undefined || hasEmptyNormalizedTarget) return 'maybe'
					return !isIn
				}
				const has = tokenSet.has(entry.token)
				return isIn ? has : !has
			}
		}

		if (filterValue === null || filterValue === undefined) {
			return () => !isIn
		}
		if (filterValue === '') {
			return () => isIn
		}
		if (typeof filterValue !== 'string') {
			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				return resolved !== undefined ? resolved : 'maybe'
			}
		}

		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery || normQuery.length < resolveEffectiveMinSearchLength(ctx.minSearchLength)) {
			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				return resolved !== undefined ? resolved : 'maybe'
			}
		}

		const queryTrigrams = await ctx.computeTrigramTokens(filterValue, key)
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined

		if (ctx.getCompactEntry && ctx.getTokenId) {
			const primaryCompiled = compileTrigramIdMatcher(queryTrigrams, ctx.getTokenId)
			const legacyCompiled = legacyTrigrams ? compileTrigramIdMatcher(legacyTrigrams, ctx.getTokenId) : undefined
			const getCompactEntry = ctx.getCompactEntry
			return (row: TDataRow) => {
				const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
				if (resolved !== undefined) return resolved

				const compact = getCompactEntry(row, key)
				if (compact?.trigramSchemeError) throw compact.trigramSchemeError
				if (!compact || queryTrigrams.size === 0) return 'maybe'
				if ((!compact.trigramIds || compact.trigramIds.length === 0) && compact.tokenId === 0 && compact.bucket !== undefined) {
					return 'maybe'
				}
				if (!compactTrigramsMatchEntry(compact.trigramIds, primaryCompiled, legacyCompiled)) {
					return !isIn
				}
				return 'maybe'
			}
		}

		return (row: TDataRow) => {
			const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
			if (resolved !== undefined) return resolved

			const entry = ctx.getEntry(row, key)
			if (!entry || queryTrigrams.size === 0) return 'maybe'
			if (entry.trigrams.size === 0 && !entry.token && entry.bucket !== undefined) return 'maybe'
			if (!trigramsMatchEntry(entry.trigrams, queryTrigrams, legacyTrigrams)) {
				return !isIn
			}
			// Trigram match on undecrypted row is a superset; preserve as candidate for both `in` and `nin`.
			return 'maybe'
		}
	}

	// EDataFilterOperator.Contains | EDataFilterOperator.Like
	if (Array.isArray(filterValue)) {
		if (filterValue.length === 0) return () => false
		const itemChecks = await Promise.all(filterValue.map(item => buildSingleContainsCheck(ctx, op, key, item)))
		return (row: TDataRow) => triOr(itemChecks, row)
	}

	return buildSingleContainsCheck(ctx, op, key, filterValue)
}

function buildRangeBucketCheck(
	ctx: ISearchIndexEvalContext,
	op: string,
	key: string,
	filterValue: unknown,
	bucketConfig: TRangeBucketConfig,
	tokenFallbackCheck?: TTriStateRowEvaluator
): TTriStateRowEvaluator {
	const isDate = bucketConfig.type === 'date'
	const isNegatedDiscrete = op === EDataFilterOperator.NotEqual || op === EDataFilterOperator.NotIn
	const lookupOp = op === EDataFilterOperator.NotEqual
		? EDataFilterOperator.Equal
		: (op === EDataFilterOperator.NotIn ? EDataFilterOperator.In : op)
	const eligibleBuckets = ctx.resolveBucketsForRange(
		lookupOp,
		filterValue,
		bucketConfig,
		ctx.getBucketsForField(key),
		key
	)
	const canCertifyFullInterval =
		!isNegatedDiscrete &&
		(op !== EDataFilterOperator.Between || isCanonicalNonInvertedBetween(filterValue, isDate, ctx.options))

	return (row: TDataRow) => {
		const rawVal = ctx.getRowFieldValue(row, key)
		if (rawVal !== undefined && !isEncryptedPayload(rawVal)) {
			return applyOperator(op, rawVal, filterValue, ctx.options)
		}

		const compact = ctx.getCompactEntry ? ctx.getCompactEntry(row, key) : undefined
		const entry = compact ? undefined : (ctx.getCompactEntry ? undefined : ctx.getEntry(row, key))
		const hasToken = compact ? compact.tokenId > 0 : Boolean(entry?.token)
		if (tokenFallbackCheck && hasToken) {
			return tokenFallbackCheck(row)
		}

		const bucketKey = (compact ? compact.bucket : entry?.bucket) ?? row[`${key}_bucket`] ?? row[`${key}_bkt`]
		if (bucketKey === undefined) {
			const rowData = row?.data && typeof row.data === 'object' ? (row.data as Record<string, unknown>) : undefined
			const rawField = row?.[key] !== undefined ? row[key] : rowData?.[key]
			if (!compact && !entry && !isEncryptedPayload(rawVal) && !isEncryptedPayload(rawField)) {
				return applyOperator(op, undefined, filterValue, ctx.options)
			}
			return 'maybe'
		}

		const bKey = String(bucketKey)
		const knownForField = ctx.getBucketsForField(key)
		const interval = getRangeBucketRange(bKey, bucketConfig)
		const inEligible =
			eligibleBuckets.has(bKey) ||
			(!knownForField.has(bKey) && (interval ? isIntervalMatchingOperator(interval, lookupOp, filterValue, isDate) : true))

		if (isNegatedDiscrete) {
			return inEligible ? 'maybe' : true
		}
		if (!inEligible) return false
		if (canCertifyFullInterval && interval && isIntervalFullyMatchingOperator(interval, op, filterValue, isDate)) {
			return true
		}
		return 'maybe'
	}
}

/**
 * Compiles a pre-tokenized synchronous tri-state row evaluator (`true | false | 'maybe'`)
 * for an active filter AST.
 */
export async function compileTriStateFilterEvaluator(
	ctx: ISearchIndexEvalContext,
	filter: TSearchFilterNode
): Promise<TIndexedRowEvaluator | null> {
	if (!filter || filter.active === false) return null

	const op = normalizeOperator(filter.operator)

	if (op === SEARCH_FILTER_NOT_OPERATOR) {
		const rawInner = filter.field
		const inner = isNestedFilterWrapper(rawInner)
			? (normalizeFilter(rawInner) ?? rawInner)
			: rawInner
		if (!inner || typeof inner !== 'object') return null
		const innerEval = await compileTriStateFilterEvaluator(ctx, inner as TSearchFilterNode)
		if (!innerEval) return null
		const notEval: TIndexedRowEvaluator = (row: TDataRow) => triNot(innerEval(row))
		notEval.isIndexed = innerEval.isIndexed
		return notEval
	}

	const isCompoundAnd = op === EDataFilterOperator.And
	const isCompoundOr = op === EDataFilterOperator.Or
	const isCompoundNand = op === EDataFilterOperator.Nand
	const isCompoundNor = op === EDataFilterOperator.Nor

	if (isCompoundNor || isCompoundNand) {
		const subFilters = extractActiveCompoundChildren(filter.field)
		if (subFilters.length === 0) {
			// Empty And/Or both return true in filterLogic; their negations are false.
			return () => false
		}

		return compileTriStateFilterEvaluator(ctx, {
			operator: isCompoundNor ? EDataFilterOperator.And : EDataFilterOperator.Or,
			field: subFilters.map(sf => negateFilterNode(sf)),
			active: true
		})
	}

	if (isCompoundAnd || isCompoundOr) {
		const subFilters = extractActiveCompoundChildren(filter.field)
		if (subFilters.length === 0) {
			return () => true
		}

		const rawEvaluators = await Promise.all(subFilters.map(sf => compileTriStateFilterEvaluator(ctx, sf)))
		const evaluators: TIndexedRowEvaluator[] = rawEvaluators.map(ev => ev ?? (() => false as TSearchTriState))
		const orderedEvaluators = isCompoundAnd
			? [...evaluators].sort((a, b) => (b.isIndexed ? 1 : 0) - (a.isIndexed ? 1 : 0))
			: evaluators

		const compoundEvaluator: TIndexedRowEvaluator = (row: TDataRow): TSearchTriState =>
			isCompoundAnd ? triAnd(orderedEvaluators, row) : triOr(orderedEvaluators, row)

		compoundEvaluator.isIndexed = evaluators.some(ev => ev.isIndexed)
		return compoundEvaluator
	}

	if (isNestedFilterWrapper(filter.field)) {
		const nested = normalizeFilter(filter.field) ?? filter.field
		return nested ? compileTriStateFilterEvaluator(ctx, nested as TSearchFilterNode) : null
	}

	const fieldObj = filter.field as Record<string, unknown>
	if (!fieldObj || typeof fieldObj !== 'object' || Array.isArray(fieldObj)) return null

	const checks: Array<{ isIndexed: boolean; fn: TTriStateRowEvaluator }> = []
	const isWhitelistEmpty = ctx.indexedFields.size === 0
	const rangeBuckets = ctx.options.rangeBuckets || ctx.options.shadowBuckets

	for (const key of Object.keys(fieldObj)) {
		const filterValue = fieldObj[key]
		const bucketConfig = rangeBuckets?.[key]
		const isDiscreteBucketOp =
			op === EDataFilterOperator.Equal ||
			op === EDataFilterOperator.NotEqual ||
			((op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) &&
				(Array.isArray(filterValue) || filterValue instanceof Set))

		if (bucketConfig && (isRangeOperator(op) || isDiscreteBucketOp)) {
			const canUseBlindIndex = ctx.isFieldBlindIndexed ? ctx.isFieldBlindIndexed(key) : true
			const tokenFallback = isDiscreteBucketOp && canUseBlindIndex
				? await buildBlindIndexCheck(ctx, op, key, filterValue)
				: undefined
			checks.push({
				isIndexed: true,
				fn: buildRangeBucketCheck(ctx, op, key, filterValue, bucketConfig, tokenFallback)
			})
			continue
		}

		const isExplicitlyIndexed = !isWhitelistEmpty && ctx.indexedFields.has(key)
		const usesEqualityToken =
			op === EDataFilterOperator.Equal ||
			op === EDataFilterOperator.NotEqual ||
			((op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) &&
				(Array.isArray(filterValue) || filterValue instanceof Set))
		const usesTrigramToken =
			isContainsLikeOperator(op) ||
			((op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) &&
				typeof filterValue === 'string')
		const hasTokenIndexForOp = usesEqualityToken
			? (ctx.isFieldBlindIndexed ? ctx.isFieldBlindIndexed(key) : (isExplicitlyIndexed || isWhitelistEmpty))
			: (usesTrigramToken
				? (ctx.isFieldTrigramIndexed ? ctx.isFieldTrigramIndexed(key) : (isExplicitlyIndexed || isWhitelistEmpty))
				: (isExplicitlyIndexed || isWhitelistEmpty))

		if (hasTokenIndexForOp && isBlindIndexOperator(op)) {
			checks.push({
				isIndexed: true,
				fn: await buildBlindIndexCheck(ctx, op, key, filterValue)
			})
		} else {
			checks.push({
				isIndexed: false,
				fn: (row: TDataRow) => {
					const resolved = evaluatePlaintextOrMissing(ctx, op, row, key, filterValue)
					return resolved !== undefined ? resolved : 'maybe'
				}
			})
		}
	}

	if (checks.length === 0) return null
	checks.sort((a, b) => (b.isIndexed ? 1 : 0) - (a.isIndexed ? 1 : 0))

	const checkFns = checks.map(c => c.fn)
	const leafEvaluator: TIndexedRowEvaluator = (row: TDataRow): TSearchTriState => triAnd(checkFns, row)
	leafEvaluator.isIndexed = checks.some(c => c.isIndexed)
	return leafEvaluator
}

/**
 * Compiles a pre-tokenized synchronous row evaluator for an active normalized filter AST.
 * Converts tri-state candidate evaluation (`true | false | 'maybe'`) to boolean (`!== false`)
 * so stage-1 filtering never drops potential matches before stage-2 post-decryption verification.
 */
export async function compileSearchFilterEvaluator(
	ctx: ISearchIndexEvalContext,
	filter: TSearchFilterNode
): Promise<TIndexedBooleanEvaluator | null> {
	const triEvaluator = await compileTriStateFilterEvaluator(ctx, filter)
	if (!triEvaluator) return null
	const evaluator: TIndexedBooleanEvaluator = (row: unknown) => triEvaluator(row as TDataRow) !== false
	evaluator.isIndexed = triEvaluator.isIndexed
	return evaluator
}
