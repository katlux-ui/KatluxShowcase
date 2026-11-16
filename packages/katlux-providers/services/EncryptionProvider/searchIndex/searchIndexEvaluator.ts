import type { IDataFilter } from '../../types'
import type { IBlindIndexOptions, TRangeBucketConfig } from '../types'
import { EDataFilterOperator } from '../../types'
import { applyOperator, normalizeFilter, compareIn } from '../../utils/filterLogic'
import {
	normalizeIndexTerm,
	negateFilterNode,
	trigramsMatchEntry,
	type ISearchIndexOptions,
	type ISearchIndexRowEntry
} from './searchIndexTypes'

export interface ISearchIndexEvalContext {
	options: ISearchIndexOptions
	minSearchLength: number
	indexedFields: Set<string>
	getEntry: (row: any, field: string) => ISearchIndexRowEntry | undefined
	getRowFieldValue: (row: any, key: string) => any
	computeToken: (term: any, fieldOrOptions?: string | IBlindIndexOptions) => Promise<string>
	computeTrigramTokens: (term: any, fieldOrOptions?: string | IBlindIndexOptions) => Promise<Set<string>>
	resolveBucketsForRange: (
		operator: string,
		targetValue: any,
		fieldOrConfig: string | TRangeBucketConfig,
		knownBuckets?: Iterable<string>
	) => Set<string>
	getBucketsForField: (field: string) => Set<string>
}

function isRangeOperator(op: any): boolean {
	return (
		op === EDataFilterOperator.GreaterThan ||
		op === EDataFilterOperator.GreaterThanOrEqual ||
		op === EDataFilterOperator.LessThan ||
		op === EDataFilterOperator.LessThanOrEqual ||
		op === EDataFilterOperator.Between
	)
}

function isNotInOperator(op: any): boolean {
	return op === EDataFilterOperator.NotIn || op === 'nin' || op === 'notin' || op === 'NotIn'
}

function isContainsLikeOperator(op: any): boolean {
	return op === EDataFilterOperator.Contains || op === EDataFilterOperator.Like || op === 'contains' || op === 'like'
}

function isBlindIndexOperator(op: any): boolean {
	return (
		op === EDataFilterOperator.Equal ||
		op === EDataFilterOperator.NotEqual ||
		op === EDataFilterOperator.In ||
		op === EDataFilterOperator.NotIn ||
		op === EDataFilterOperator.Contains ||
		op === EDataFilterOperator.Like
	)
}

/**
 * Evaluates a single field condition against an indexed row entry (stage-1 async check).
 */
export async function evaluateSearchField(
	ctx: ISearchIndexEvalContext,
	operator: string,
	row: any,
	field: string,
	filterValue: any
): Promise<boolean | null> {
	const entry = ctx.getEntry(row, field)
	if (!entry) return null

	const rangeBuckets = ctx.options.rangeBuckets || (ctx.options as any).shadowBuckets
	const bucketConfig = rangeBuckets?.[field]
	if (bucketConfig && isRangeOperator(operator)) {
		const eligible = ctx.resolveBucketsForRange(operator, filterValue, bucketConfig)
		if (entry.bucket !== undefined) return eligible.has(entry.bucket)
		const precomputed = row[`${field}_bucket`] ?? row[`${field}_bkt`]
		if (precomputed !== undefined) return eligible.has(String(precomputed))
		const rawVal = ctx.getRowFieldValue(row, field)
		if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
			return applyOperator(operator, rawVal, filterValue, ctx.options)
		}
		return true
	}

	if (operator === EDataFilterOperator.Equal || operator === EDataFilterOperator.NotEqual) {
		const expectEqual = operator === EDataFilterOperator.Equal
		const queryToken = await ctx.computeToken(filterValue, field)
		if (entry.token === queryToken) return expectEqual
		if (ctx.options.allowLegacyUnscopedTokens) {
			const legacyToken = await ctx.computeToken(filterValue)
			return expectEqual ? entry.token === legacyToken : entry.token !== legacyToken
		}
		return !expectEqual
	}

	if (operator === EDataFilterOperator.In || isNotInOperator(operator)) {
		const isIn = operator === EDataFilterOperator.In
		if (Array.isArray(filterValue) || filterValue instanceof Set) {
			const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
			for (const val of values) {
				const queryToken = await ctx.computeToken(val, field)
				if (entry.token === queryToken) return isIn
				if (ctx.options.allowLegacyUnscopedTokens) {
					const legacyToken = await ctx.computeToken(val)
					if (entry.token === legacyToken) return isIn
				}
			}
			const rawVal = ctx.getRowFieldValue(row, field)
			if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
				const matched = compareIn(rawVal, filterValue, ctx.options)
				return isIn ? matched : !matched
			}
			return !isIn
		}

		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery) return true

		if (normQuery.length < ctx.minSearchLength) {
			const rawVal = ctx.getRowFieldValue(row, field)
			if (typeof rawVal === 'string') {
				const matched = normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
				return isIn ? matched : !matched
			}
			return true
		}

		const queryTrigramTokens = await ctx.computeTrigramTokens(filterValue, field)
		if (queryTrigramTokens.size === 0) return true
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined
		if (!trigramsMatchEntry(entry.trigrams, queryTrigramTokens, legacyTrigrams)) {
			return !isIn
		}
		const rawVal = ctx.getRowFieldValue(row, field)
		if (typeof rawVal === 'string') {
			const matched = normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
			return isIn ? matched : !matched
		}
		return isIn
	}

	if (isContainsLikeOperator(operator)) {
		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery) return true
		if (normQuery.length < ctx.minSearchLength) {
			const rawVal = ctx.getRowFieldValue(row, field)
			if (typeof rawVal === 'string') {
				return normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
			}
			return true
		}

		const queryTrigramTokens = await ctx.computeTrigramTokens(filterValue, field)
		if (queryTrigramTokens.size === 0) return true
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined
		if (!trigramsMatchEntry(entry.trigrams, queryTrigramTokens, legacyTrigrams)) {
			return false
		}
		const rawVal = ctx.getRowFieldValue(row, field)
		if (typeof rawVal === 'string') {
			return normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
		}
		return true
	}

	return null
}

async function buildBlindIndexCheck(
	ctx: ISearchIndexEvalContext,
	op: any,
	key: string,
	filterValue: any,
	fallbackWhenMissingEntry: boolean
): Promise<(row: any) => boolean> {
	if (op === EDataFilterOperator.Equal || op === EDataFilterOperator.NotEqual) {
		const expectEqual = op === EDataFilterOperator.Equal
		const queryToken = await ctx.computeToken(filterValue, key)
		const legacyToken = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeToken(filterValue)
			: undefined

		return (row: any) => {
			const entry = ctx.getEntry(row, key)
			if (!entry) {
				if (fallbackWhenMissingEntry) {
					return applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
				}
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
			const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))

			return (row: any) => {
				const entry = ctx.getEntry(row, key)
				if (entry) {
					const has = tokenSet.has(entry.token)
					if (has) return isIn
					if (!fallbackWhenMissingEntry) {
						const rawVal = ctx.getRowFieldValue(row, key)
						if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
							const matched = compareIn(rawVal, filterValue, ctx.options)
							return isIn ? matched : !matched
						}
					}
					return !isIn
				}
				if (fallbackWhenMissingEntry) {
					return applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
				}
				const rawVal = ctx.getRowFieldValue(row, key)
				if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
					const matched = compareIn(rawVal, filterValue, ctx.options)
					return isIn ? matched : !matched
				}
				return !isIn
			}
		}

		const normQuery = normalizeIndexTerm(filterValue, ctx.options)
		if (!normQuery) return () => true

		if (normQuery.length < ctx.minSearchLength) {
			return (row: any) => {
				if (fallbackWhenMissingEntry && !ctx.getEntry(row, key)) {
					return applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
				}
				const rawVal = ctx.getRowFieldValue(row, key)
				if (typeof rawVal === 'string') {
					const matched = normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
					return isIn ? matched : !matched
				}
				return true
			}
		}

		const queryTrigrams = await ctx.computeTrigramTokens(filterValue, key)
		const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
			? await ctx.computeTrigramTokens(filterValue)
			: undefined

		return (row: any) => {
			if (!fallbackWhenMissingEntry) {
				const rawVal = ctx.getRowFieldValue(row, key)
				if (typeof rawVal === 'string') {
					const matched = normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
					return isIn ? matched : !matched
				}
			}
			const entry = ctx.getEntry(row, key)
			if (!entry) {
				if (fallbackWhenMissingEntry) {
					return applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
				}
				return !isIn
			}
			if (!trigramsMatchEntry(entry.trigrams, queryTrigrams, legacyTrigrams)) {
				return !isIn
			}
			if (fallbackWhenMissingEntry) {
				const rawVal = ctx.getRowFieldValue(row, key)
				if (typeof rawVal === 'string') {
					const matched = normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
					return isIn ? matched : !matched
				}
			}
			return isIn
		}
	}

	// EDataFilterOperator.Contains | EDataFilterOperator.Like
	const normQuery = normalizeIndexTerm(filterValue, ctx.options)
	if (!normQuery) return () => true

	if (normQuery.length < ctx.minSearchLength) {
		return (row: any) => {
			const rawVal = ctx.getRowFieldValue(row, key)
			if (typeof rawVal === 'string') {
				return normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
			}
			return true
		}
	}

	const queryTrigrams = await ctx.computeTrigramTokens(filterValue, key)
	const legacyTrigrams = ctx.options.allowLegacyUnscopedTokens
		? await ctx.computeTrigramTokens(filterValue)
		: undefined

	return (row: any) => {
		if (!fallbackWhenMissingEntry) {
			const rawVal = ctx.getRowFieldValue(row, key)
			if (typeof rawVal === 'string') {
				return normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
			}
			const entry = ctx.getEntry(row, key)
			if (!entry) return false
			return trigramsMatchEntry(entry.trigrams, queryTrigrams, legacyTrigrams)
		}

		const entry = ctx.getEntry(row, key)
		if (entry && !trigramsMatchEntry(entry.trigrams, queryTrigrams, legacyTrigrams)) {
			return false
		}
		const rawVal = ctx.getRowFieldValue(row, key)
		if (typeof rawVal === 'string') {
			return normalizeIndexTerm(rawVal, ctx.options).includes(normQuery)
		}
		return entry ? true : applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
	}
}

/**
 * Compiles a pre-tokenized synchronous row evaluator for an active normalized filter AST.
 */
export async function compileSearchFilterEvaluator(
	ctx: ISearchIndexEvalContext,
	filter: IDataFilter
): Promise<((row: any) => boolean) | null> {
	if (!filter || filter.active === false) return null

	const op = filter.operator
	const isCompoundAnd = op === EDataFilterOperator.And
	const isCompoundOr = op === EDataFilterOperator.Or
	const isCompoundNand = op === EDataFilterOperator.Nand
	const isCompoundNor = op === EDataFilterOperator.Nor

	if (isCompoundNor || isCompoundNand) {
		const subFilters: IDataFilter[] = Array.isArray(filter.field)
			? (filter.field as IDataFilter[])
			: (typeof filter.field === 'object' && filter.field !== null ? Object.values(filter.field as Record<string, any>) : [])

		return compileSearchFilterEvaluator(ctx, {
			operator: isCompoundNor ? EDataFilterOperator.And : EDataFilterOperator.Or,
			field: subFilters.map(sf => negateFilterNode(sf)),
			active: true
		})
	}

	if (isCompoundAnd || isCompoundOr) {
		const subFilters: IDataFilter[] = Array.isArray(filter.field)
			? (filter.field as IDataFilter[])
			: (typeof filter.field === 'object' ? Object.values(filter.field as Record<string, any>) : [])

		const evaluators = await Promise.all(subFilters.map(sf => compileSearchFilterEvaluator(ctx, sf)))
		const orderedEvaluators = isCompoundAnd
			? [...evaluators].sort((a, b) => (b && (b as any).isIndexed ? 1 : 0) - (a && (a as any).isIndexed ? 1 : 0))
			: evaluators

		const compoundEvaluator = (row: any) => {
			if (isCompoundAnd) {
				for (const ev of orderedEvaluators) {
					if (!ev || !ev(row)) return false
				}
				return true
			}
			for (const ev of orderedEvaluators) {
				if (ev && ev(row)) return true
			}
			return false
		}

		;(compoundEvaluator as any).isIndexed = evaluators.some(ev => ev && (ev as any).isIndexed)
		return compoundEvaluator
	}

	if (filter.field && typeof filter.field === 'object' && ('operator' in filter.field || 'and' in filter.field || 'or' in filter.field)) {
		const nested = normalizeFilter(filter.field)
		return nested ? compileSearchFilterEvaluator(ctx, nested) : null
	}

	const fieldObj = filter.field as Record<string, any>
	if (!fieldObj || typeof fieldObj !== 'object') return null

	const checks: Array<{ isIndexed: boolean; fn: (row: any) => boolean }> = []
	const isWhitelistEmpty = ctx.indexedFields.size === 0

	for (const key of Object.keys(fieldObj)) {
		const filterValue = fieldObj[key]
		const rangeBuckets = ctx.options.rangeBuckets || (ctx.options as any).shadowBuckets
		const bucketConfig = rangeBuckets?.[key]

		if (bucketConfig && (isRangeOperator(op) || op === EDataFilterOperator.Equal || op === EDataFilterOperator.In)) {
			const eligibleBuckets = ctx.resolveBucketsForRange(op, filterValue, bucketConfig, ctx.getBucketsForField(key))
			checks.push({
				isIndexed: true,
				fn: (row: any) => {
					const rawVal = ctx.getRowFieldValue(row, key)
					if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
						return applyOperator(op, rawVal, filterValue, ctx.options)
					}
					const entry = ctx.getEntry(row, key)
					if (entry && entry.bucket !== undefined) return eligibleBuckets.has(entry.bucket)
					const precomputed = row[`${key}_bucket`] ?? row[`${key}_bkt`]
					if (precomputed !== undefined) return eligibleBuckets.has(String(precomputed))
					return true
				}
			})
			continue
		}

		const isExplicitlyIndexed = !isWhitelistEmpty && ctx.indexedFields.has(key)
		if ((isExplicitlyIndexed || isWhitelistEmpty) && isBlindIndexOperator(op)) {
			checks.push({
				isIndexed: true,
				fn: await buildBlindIndexCheck(ctx, op, key, filterValue, isWhitelistEmpty)
			})
		} else {
			checks.push({
				isIndexed: false,
				fn: (row: any) => applyOperator(op, ctx.getRowFieldValue(row, key), filterValue, ctx.options)
			})
		}
	}

	if (checks.length === 0) return null
	checks.sort((a, b) => (b.isIndexed ? 1 : 0) - (a.isIndexed ? 1 : 0))

	const leafEvaluator = (row: any) => {
		for (const chk of checks) {
			if (!chk.fn(row)) return false
		}
		return true
	}
	;(leafEvaluator as any).isIndexed = checks.some(c => c.isIndexed)
	return leafEvaluator
}

