import type { IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'
import type {
	IBlindIndexFieldConfig,
	IBlindIndexKeyring,
	ITrigramFieldConfig,
	IRangeBucketFieldConfig,
	TRangeBucketConfig,
	IEncryptedFilterRewriteOptions,
	IRewrittenEncryptedFilters
} from './types'
import { CKeyManager } from './CKeyManager'
import { extractTrigrams } from './CSearchIndex'
import { resolveBucketsForRange } from './rangeBucketing'
import type { INormalizeOptions } from '../utils/normalization'

function isCompoundOperator(op: any): boolean {
	return (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor
	)
}

/**
 * Server query rewriter utility for encrypted, blind-indexed, trigram-indexed, and shadow-bucketed columns.
 *
 * Operates strictly as an IDataFilter AST transformation function (No ORM / No SQL generation).
 * Automatically translates high-level filters on encrypted fields into persistence queries against
 * indexed persistence columns:
 * 1. Exact Match (`==`, `!=`, `in`, `nin`) -> Blind index tokens across multi-KID keyring (`_bidx`)
 * 2. Substring Search (`contains`, `like`) -> Trigram token containment (`_trigrams`)
 * 3. Range Queries (`<`, `<=`, `>`, `>=`, `between`) -> Shadow discrete bucket tokens (`_bucket`)
 *
 * Preserves compound boolean trees (and, or, nand, nor) seamlessly.
 *
 * @param filters - Single IDataFilter or array of filters
 * @param options - Configuration mapping fields to blind index keyrings, trigrams, and range buckets
 */
export async function rewriteEncryptedFilters(
	filters: IDataFilter | IDataFilter[],
	options: IEncryptedFilterRewriteOptions
): Promise<IRewrittenEncryptedFilters> {
	if (!options || typeof options !== 'object') {
		throw new Error('[rewriteEncryptedFilters] options must be provided.')
	}

	const maxCandidateTokens = options.maxCandidateTokens ?? 500

	const blindIndexFields: Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring> = {
		...(options.blindIndexFields ?? {})
	}
	const trigramFields: Record<string, ITrigramFieldConfig | IBlindIndexKeyring> = {
		...(options.trigramFields ?? {})
	}
	const rangeBucketFields: Record<string, IRangeBucketFieldConfig | TRangeBucketConfig> = {
		...(options.rangeBucketFields ?? {}),
		...(options.rangeBuckets ?? {})
	}

	const rawFields = (options as any).fields
	if (rawFields && typeof rawFields === 'object') {
		for (const [key, val] of Object.entries<any>(rawFields)) {
			if (!val) continue
			if ((val.blindIndex || val.keyring) && !blindIndexFields[key]) {
				blindIndexFields[key] = val.blindIndex || val
			}
			if ((val.trigrams || val.trigramKeyring || val.trigramColumn) && !trigramFields[key]) {
				trigramFields[key] = val.trigrams || { keyring: val.keyring || val.trigramKeyring, column: val.trigramColumn }
			}
			if ((val.rangeBucket || val.rangeBuckets) && !rangeBucketFields[key]) {
				rangeBucketFields[key] = val.rangeBucket || val.rangeBuckets
			}
		}
	}

	const normalizeOpts: INormalizeOptions | undefined = options.normalizeOptions ?? (
		options.locale || options.asciiFold || options.normalizer
			? { locale: options.locale, asciiFold: options.asciiFold, normalizer: options.normalizer }
			: undefined
	)
	let totalCandidatesCount = 0

	async function rewriteLeaf(
		fieldName: string,
		op: any,
		rawValue: any,
		active?: boolean,
		isDirectDescriptor?: boolean
	): Promise<any> {
		const bidxConfig = blindIndexFields[fieldName]
		const triConfig = trigramFields[fieldName] || (
			bidxConfig && ((bidxConfig as any).trigrams || (bidxConfig as any).trigramColumn)
				? bidxConfig
				: undefined
		)
		const bucketConfigEntry = rangeBucketFields[fieldName]

		const hasBlindIndex = Boolean(bidxConfig)
		const hasTrigrams = Boolean(triConfig)
		const hasRangeBucket = Boolean(bucketConfigEntry)

		// Unencrypted field: pass through unchanged
		if (!hasBlindIndex && !hasTrigrams && !hasRangeBucket) {
			if (isDirectDescriptor) {
				return {
					field: fieldName,
					operator: op,
					value: rawValue,
					active: active !== false
				}
			}
			return {
				operator: op,
				field: { [fieldName]: rawValue },
				active: active !== false
			}
		}

		const isRangeOp =
			op === EDataFilterOperator.GreaterThan ||
			op === EDataFilterOperator.GreaterThanOrEqual ||
			op === EDataFilterOperator.LessThan ||
			op === EDataFilterOperator.LessThanOrEqual ||
			op === EDataFilterOperator.Between

		const isScalarInOrNotIn =
			(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) &&
			!(Array.isArray(rawValue) || rawValue instanceof Set)

		const isSubstringOp =
			op === EDataFilterOperator.Contains ||
			op === EDataFilterOperator.Like ||
			isScalarInOrNotIn

		const isEquality =
			op === EDataFilterOperator.Equal ||
			(op === EDataFilterOperator.In && !isScalarInOrNotIn)

		const isNegation =
			op === EDataFilterOperator.NotEqual ||
			(op === EDataFilterOperator.NotIn && !isScalarInOrNotIn)

		// ── 1. Range Operators (<, <=, >, >=, between) ──────────────────────────
		if (isRangeOp) {
			if (!hasRangeBucket) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on encrypted field '${fieldName}'. Range queries require a shadow bucket configuration (TASK-031). Plaintext fallback queries on blind-indexed columns are prohibited.`
				)
			}

			const targetColumn = (typeof bucketConfigEntry === 'object' && 'column' in bucketConfigEntry && bucketConfigEntry.column)
				? bucketConfigEntry.column
				: `${fieldName}_bucket`

			const bucketConfig: TRangeBucketConfig = (typeof bucketConfigEntry === 'object' && 'config' in bucketConfigEntry)
				? bucketConfigEntry.config
				: (bucketConfigEntry as TRangeBucketConfig)

			const knownBuckets = options.knownBuckets?.[fieldName]
			const candidateBuckets = Array.from(resolveBucketsForRange(op, rawValue, bucketConfig, knownBuckets))

			totalCandidatesCount += candidateBuckets.length
			if (totalCandidatesCount > maxCandidateTokens) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
				)
			}

			if (isDirectDescriptor) {
				return {
					field: targetColumn,
					operator: EDataFilterOperator.In,
					value: candidateBuckets,
					active: active !== false
				}
			}

			return {
				operator: EDataFilterOperator.In,
				field: {
					[targetColumn]: candidateBuckets
				},
				active: active !== false
			}
		}

		// ── 2. Substring Search (contains, like) ───────────────────────────────
		if (isSubstringOp) {
			if (!hasTrigrams || !triConfig) {
				if (isScalarInOrNotIn) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' with scalar string requires trigram search configuration on encrypted field '${fieldName}'. Set-membership requires an Array or Set.`
					)
				}
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on encrypted field '${fieldName}'. Substring queries require trigram search configuration. Plaintext fallback queries on blind-indexed columns are prohibited.`
				)
			}

			const keyring: IBlindIndexKeyring = typeof triConfig === 'object' && 'keyring' in triConfig
				? triConfig.keyring
				: (triConfig as IBlindIndexKeyring)

			const targetColumn = typeof triConfig === 'object' && 'column' in triConfig && triConfig.column
				? triConfig.column
				: (typeof triConfig === 'object' && (triConfig as any).trigramColumn
					? (triConfig as any).trigramColumn
					: `${fieldName}_trigrams`)

			const queryStr = String(rawValue ?? '').trim()
			if (queryStr.length < 3) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_TRIGRAM_QUERY_TOO_SHORT: Substring query on '${fieldName}' must be at least 3 characters.`
				)
			}

			const trigrams = extractTrigrams(queryStr, normalizeOpts)
			const tokenCandidates: string[] = []
			const seen = new Set<string>()

			for (const tri of trigrams) {
				const tokens = await CKeyManager.computeMultiBlindIndex(tri, keyring, {
					...normalizeOpts,
					field: fieldName,
					type: 'tri'
				})
				for (const t of tokens) {
					if (!seen.has(t)) {
						seen.add(t)
						tokenCandidates.push(t)
					}
				}
			}

			totalCandidatesCount += tokenCandidates.length
			if (totalCandidatesCount > maxCandidateTokens) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
				)
			}

			const outSubOp = op === EDataFilterOperator.NotIn ? EDataFilterOperator.NotIn : EDataFilterOperator.Contains

			if (isDirectDescriptor) {
				return {
					field: targetColumn,
					operator: outSubOp,
					value: tokenCandidates,
					active: active !== false
				}
			}

			return {
				operator: outSubOp,
				field: {
					[targetColumn]: tokenCandidates
				},
				active: active !== false
			}
		}

		// ── 3. Exact Match & Set Membership (==, !=, in, nin) ─────────────────
		if (isEquality || isNegation) {
			if (hasBlindIndex && bidxConfig) {
				const keyring: IBlindIndexKeyring = typeof bidxConfig === 'object' && 'keyring' in bidxConfig
					? bidxConfig.keyring
					: (bidxConfig as IBlindIndexKeyring)

				const targetColumn = typeof bidxConfig === 'object' && 'column' in bidxConfig && bidxConfig.column
					? bidxConfig.column
					: `${fieldName}_bidx`

				const rawValues: any[] = Array.isArray(rawValue) ? rawValue : (rawValue instanceof Set ? Array.from(rawValue) : [rawValue])
				const tokenCandidates: string[] = []
				const seen = new Set<string>()

				for (const val of rawValues) {
					const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring, normalizeOpts)
					for (const t of tokens) {
						if (!seen.has(t)) {
							seen.add(t)
							tokenCandidates.push(t)
						}
					}
				}

				totalCandidatesCount += tokenCandidates.length
				if (totalCandidatesCount > maxCandidateTokens) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
					)
				}

				const outOp = isEquality ? EDataFilterOperator.In : EDataFilterOperator.NotIn

				if (isDirectDescriptor) {
					return {
						field: targetColumn,
						operator: outOp,
						value: tokenCandidates,
						active: active !== false
					}
				}

				return {
					operator: outOp,
					field: {
						[targetColumn]: tokenCandidates
					},
					active: active !== false
				}
			}

			if (hasRangeBucket) {
				// Pure shadow bucket field exact equality / membership
				const targetColumn = (typeof bucketConfigEntry === 'object' && 'column' in bucketConfigEntry && bucketConfigEntry.column)
					? bucketConfigEntry.column
					: `${fieldName}_bucket`

				const bucketConfig: TRangeBucketConfig = (typeof bucketConfigEntry === 'object' && 'config' in bucketConfigEntry)
					? bucketConfigEntry.config
					: (bucketConfigEntry as TRangeBucketConfig)

				const knownBuckets = options.knownBuckets?.[fieldName]
				const bucketOp = isEquality ? EDataFilterOperator.Equal : EDataFilterOperator.NotEqual
				const candidateBuckets = Array.from(resolveBucketsForRange(bucketOp, rawValue, bucketConfig, knownBuckets))

				totalCandidatesCount += candidateBuckets.length
				if (totalCandidatesCount > maxCandidateTokens) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
					)
				}

				const outOp = isEquality ? EDataFilterOperator.In : EDataFilterOperator.NotIn

				if (isDirectDescriptor) {
					return {
						field: targetColumn,
						operator: outOp,
						value: candidateBuckets,
						active: active !== false
					}
				}

				return {
					operator: outOp,
					field: {
						[targetColumn]: candidateBuckets
					},
					active: active !== false
				}
			}
		}

		// ── 4. Unsupported Operator on Encrypted Field ────────────────────────
		throw new Error(
			`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on blind index field '${fieldName}'. Blind indexes only support exact equality and set membership ('==', '!=', 'in', 'nin'). Plaintext fallback queries on blind-indexed columns are prohibited.`
		)
	}

	async function rewriteFilterNode(item: any): Promise<any> {
		if (!item || typeof item !== 'object') {
			return item
		}

		if (Array.isArray(item)) {
			return Promise.all(item.map(child => rewriteFilterNode(child)))
		}

		// ── Shorthand Compound Filter ({ and: [...] }, { or: [...] }, { nand: [...] }, { nor: [...] }) ──
		const compoundOp =
			item[EDataFilterOperator.And] !== undefined ? EDataFilterOperator.And :
			item[EDataFilterOperator.Or] !== undefined ? EDataFilterOperator.Or :
			item[EDataFilterOperator.Nand] !== undefined ? EDataFilterOperator.Nand :
			item[EDataFilterOperator.Nor] !== undefined ? EDataFilterOperator.Nor :
			undefined

		if (item.operator === undefined && item.field === undefined && compoundOp !== undefined) {
			const rawChildren = item[compoundOp]
			const active = item.active !== false

			if (Array.isArray(rawChildren)) {
				const rewrittenChildren = await Promise.all(
					rawChildren.map(child => rewriteFilterNode(child))
				)
				return {
					...item,
					operator: compoundOp,
					field: rewrittenChildren,
					[compoundOp]: rewrittenChildren,
					active
				}
			}

			if (rawChildren && typeof rawChildren === 'object') {
				const isSubFilterMap = Object.values(rawChildren).some(
					v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp)
				)

				if (isSubFilterMap) {
					const rewrittenField: Record<string, any> = {}
					for (const [key, sub] of Object.entries(rawChildren)) {
						rewrittenField[key] = await rewriteFilterNode(sub)
					}
					return {
						...item,
						operator: compoundOp,
						field: rewrittenField,
						[compoundOp]: rewrittenField,
						active
					}
				}

				// Key-value criteria
				const rewrittenLeaves: any[] = []
				for (const [key, val] of Object.entries(rawChildren)) {
					const rewrittenLeaf = await rewriteLeaf(key, EDataFilterOperator.Equal, val, active, false)
					rewrittenLeaves.push(rewrittenLeaf)
				}
				return {
					...item,
					operator: compoundOp,
					field: rewrittenLeaves,
					[compoundOp]: rewrittenLeaves,
					active
				}
			}

			return item
		}

		// ── Shorthand Leaf: { email: 'alice@example.com' } ─────────────────────
		if (item.operator === undefined && item.field === undefined) {
			const leafKeys = Object.keys(item).filter(k => k !== 'active')
			if (leafKeys.length === 1) {
				const key = leafKeys[0]
				const isManaged = Boolean(
					blindIndexFields[key] ||
					trigramFields[key] ||
					rangeBucketFields[key]
				)
				if (!isManaged) {
					return item
				}
				return rewriteLeaf(key, EDataFilterOperator.Equal, item[key], item.active, false)
			} else if (leafKeys.length > 1) {
				const hasEncryptedKey = leafKeys.some(k => Boolean(
					blindIndexFields[k] ||
					trigramFields[k] ||
					rangeBucketFields[k]
				))
				if (!hasEncryptedKey) {
					return item
				}
				const rewrittenChildren = await Promise.all(
					leafKeys.map(k => rewriteLeaf(k, EDataFilterOperator.Equal, item[k], item.active, false))
				)
				return {
					operator: EDataFilterOperator.And,
					field: rewrittenChildren,
					active: item.active !== false
				}
			}
		}

		const op = item.operator

		// ── Logical Compound Filter (and, or, nand, nor) ───────────────────────
		if (isCompoundOperator(op)) {
			if (Array.isArray(item.field)) {
				const rewrittenChildren = await Promise.all(
					item.field.map((child: any) => rewriteFilterNode(child))
				)
				return {
					...item,
					field: rewrittenChildren
				}
			}

			if (item.field && typeof item.field === 'object') {
				// Sub-filter dictionary: { f1: filterA, f2: filterB }
				const isSubFilterMap = Object.values(item.field).some(
					v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp)
				)

				if (isSubFilterMap) {
					const rewrittenField: Record<string, any> = {}
					for (const [key, sub] of Object.entries(item.field)) {
						rewrittenField[key] = await rewriteFilterNode(sub)
					}
					return {
						...item,
						field: rewrittenField
					}
				}

				// Key-value pairs of criteria under a compound operator
				const rewrittenLeaves: any[] = []
				for (const [key, val] of Object.entries(item.field)) {
					const rewrittenLeaf = await rewriteLeaf(key, EDataFilterOperator.Equal, val, item.active, false)
					rewrittenLeaves.push(rewrittenLeaf)
				}
				return {
					...item,
					field: rewrittenLeaves
				}
			}

			return item
		}

		// ── Nested Filter Object: { operator: '==', field: { operator: ... } } ──
		if (
			item.field &&
			typeof item.field === 'object' &&
			(
				'operator' in item.field ||
				EDataFilterOperator.And in item.field ||
				EDataFilterOperator.Or in item.field ||
				EDataFilterOperator.Nand in item.field ||
				EDataFilterOperator.Nor in item.field
			)
		) {
			return {
				...item,
				field: await rewriteFilterNode(item.field)
			}
		}

		// ── Direct Field Descriptor: { field: 'email', operator: '==', value: ... }
		if (typeof item.field === 'string') {
			const isManaged = Boolean(
				blindIndexFields[item.field] ||
				trigramFields[item.field] ||
				rangeBucketFields[item.field]
			)
			if (!isManaged) {
				// Unencrypted field: pass through unchanged
				return item
			}
			const val = item.value !== undefined ? item.value : (item.val !== undefined ? item.val : item.target)
			return rewriteLeaf(item.field, op ?? EDataFilterOperator.Equal, val, item.active, true)
		}

		// ── Standard Katlux Filter: { operator: '==', field: { email: ... } } ───
		if (item.field && typeof item.field === 'object') {
			const keys = Object.keys(item.field)
			if (keys.length === 1) {
				const key = keys[0]
				const isManaged = Boolean(
					blindIndexFields[key] ||
					trigramFields[key] ||
					rangeBucketFields[key]
				)
				if (!isManaged) {
					// Unencrypted field: pass through unchanged
					return item
				}
				return rewriteLeaf(key, op ?? EDataFilterOperator.Equal, item.field[key], item.active, false)
			} else if (keys.length > 1) {
				const hasEncryptedKey = keys.some(k => Boolean(
					blindIndexFields[k] ||
					trigramFields[k] ||
					rangeBucketFields[k]
				))
				if (!hasEncryptedKey) {
					// Unencrypted fields: pass through unchanged
					return item
				}
				// Expand multi-key fields into an AND compound filter
				const rewrittenChildren = await Promise.all(
					keys.map(k => rewriteLeaf(k, op ?? EDataFilterOperator.Equal, item.field[k], item.active, false))
				)
				return {
					operator: EDataFilterOperator.And,
					field: rewrittenChildren,
					active: item.active !== false
				}
			}
		}

		return item
	}

	const rewritten = Array.isArray(filters)
		? await Promise.all(filters.map(f => rewriteFilterNode(f)))
		: await rewriteFilterNode(filters)

	return {
		filters: rewritten,
		totalCandidateTokens: totalCandidatesCount
	}
}
