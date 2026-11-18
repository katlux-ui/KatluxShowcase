import type { IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'
import type {
	IBlindIndexFieldConfig,
	IBlindIndexKeyring,
	IBlindIndexVersionConfig,
	ITrigramFieldConfig,
	IRangeBucketFieldConfig,
	TRangeBucketConfig,
	IEncryptedFilterRewriteOptions,
	IRewrittenEncryptedFilters
} from './types'
import { CKeyManager } from './CKeyManager'
import { computeBlindIndexSchemeId } from './keyManager/keySignatures'
import { extractTrigrams } from './CSearchIndex'
import { resolveBucketsForRangeUnchecked, validateRangeBucketConfig } from './rangeBucketing'
import type { INormalizeOptions } from '../utils/normalization'

interface IResolvedQueryVersionSpec {
	normalizeOpts: INormalizeOptions
	version?: string | number
	versionTag?: string | boolean
	allowLegacyUnscoped: boolean
}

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

	for (const [fieldName, rawEntry] of Object.entries(rangeBucketFields)) {
		if (!rawEntry) continue
		const isFieldCfg = typeof rawEntry === 'object' && 'config' in rawEntry
		const cfg: TRangeBucketConfig = isFieldCfg
			? (rawEntry as IRangeBucketFieldConfig).config
			: (rawEntry as TRangeBucketConfig)
		const allowSensitiveBucket = Boolean(
			options.allowSensitiveBucket ||
			(isFieldCfg && (rawEntry as IRangeBucketFieldConfig).allowSensitiveBucket)
		)
		validateRangeBucketConfig(cfg, fieldName, { allowSensitiveBucket })
	}

	const normalizeOpts: INormalizeOptions | undefined = options.normalizeOptions ?? (
		options.locale || options.asciiFold || options.normalizer || options.normalizerId
			? {
				locale: options.locale,
				asciiFold: options.asciiFold,
				normalizer: options.normalizer,
				normalizerId: options.normalizerId
			}
			: undefined
	)

	const tokenSchemeId = computeBlindIndexSchemeId({
		...normalizeOpts,
		legacyUnscopedTokens: false
	})

	if (options.expectedTokenScheme && options.expectedTokenScheme !== tokenSchemeId) {
		throw new Error(
			`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_MISMATCH: Configured blind-index scheme "${tokenSchemeId}" does not match expectedTokenScheme "${options.expectedTokenScheme}". Re-index persisted tokens with reencryptDataset before querying with updated normalization or scope options.`
		)
	}

	function resolveFieldVersionSpecs(fieldConfig: any): IResolvedQueryVersionSpec[] {
		const isFieldCfg = Boolean(fieldConfig && typeof fieldConfig === 'object' && 'keyring' in fieldConfig)
		const baseNorm: INormalizeOptions = {
			locale: (isFieldCfg ? fieldConfig.locale : undefined) ?? normalizeOpts?.locale,
			asciiFold: (isFieldCfg ? fieldConfig.asciiFold : undefined) ?? normalizeOpts?.asciiFold,
			normalizer: (isFieldCfg ? fieldConfig.normalizer : undefined) ?? normalizeOpts?.normalizer,
			normalizerId: (isFieldCfg ? fieldConfig.normalizerId : undefined) ?? normalizeOpts?.normalizerId
		}
		const primaryVersion = isFieldCfg && fieldConfig.version !== undefined ? fieldConfig.version : options.version
		const primaryVersionTag = isFieldCfg && fieldConfig.versionTag !== undefined ? fieldConfig.versionTag : options.versionTag
		const primaryAllowLegacyUnscoped = Boolean(
			(isFieldCfg ? fieldConfig.allowLegacyUnscopedTokens : undefined) ?? options.allowLegacyUnscopedTokens
		)
		const rawPrev: Array<string | number | IBlindIndexVersionConfig> = (
			isFieldCfg && fieldConfig.previousVersions !== undefined
				? fieldConfig.previousVersions
				: options.previousVersions
		) ?? []

		const specs: IResolvedQueryVersionSpec[] = [
			{
				normalizeOpts: baseNorm,
				version: primaryVersion,
				versionTag: primaryVersionTag,
				allowLegacyUnscoped: primaryAllowLegacyUnscoped
			}
		]

		for (const prev of rawPrev) {
			if (typeof prev === 'string' || typeof prev === 'number') {
				if (prev === '' || prev === 'unversioned') {
					specs.push({
						normalizeOpts: baseNorm,
						version: undefined,
						versionTag: false,
						allowLegacyUnscoped: false
					})
				} else {
					specs.push({
						normalizeOpts: baseNorm,
						version: prev,
						versionTag: primaryVersionTag ? true : undefined,
						allowLegacyUnscoped: false
					})
				}
			} else if (prev && typeof prev === 'object') {
				specs.push({
					normalizeOpts: {
						locale: prev.locale ?? baseNorm.locale,
						asciiFold: prev.asciiFold ?? baseNorm.asciiFold,
						normalizer: prev.normalizer ?? baseNorm.normalizer,
						normalizerId: prev.normalizerId ?? baseNorm.normalizerId
					},
					version: prev.version,
					versionTag: prev.versionTag !== undefined ? prev.versionTag : (primaryVersionTag ? true : undefined),
					allowLegacyUnscoped: Boolean(prev.allowLegacyUnscopedTokens ?? prev.legacyUnscopedTokens)
				})
			}
		}

		return specs
	}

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

		const normOp = typeof op === 'string' ? op.toLowerCase().trim() : op
		const isBucketOnly = hasRangeBucket && !hasBlindIndex && !hasTrigrams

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

		const isScalarInOrNotIn =
			!isBucketOnly &&
			(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn || normOp === 'in' || normOp === 'nin' || normOp === 'notin') &&
			!(Array.isArray(rawValue) || rawValue instanceof Set)

		const isSubstringOp =
			op === EDataFilterOperator.Contains ||
			op === EDataFilterOperator.Like ||
			normOp === 'contains' ||
			normOp === 'like' ||
			isScalarInOrNotIn

		const isEquality =
			op === EDataFilterOperator.Equal ||
			normOp === 'eq' ||
			normOp === '===' ||
			((op === EDataFilterOperator.In || normOp === 'in') && !isScalarInOrNotIn)

		const isNegation =
			op === EDataFilterOperator.NotEqual ||
			normOp === 'ne' ||
			normOp === '!==' ||
			((op === EDataFilterOperator.NotIn || normOp === 'nin' || normOp === 'notin') && !isScalarInOrNotIn)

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
			const candidateBuckets = Array.from(resolveBucketsForRangeUnchecked(op, rawValue, bucketConfig, knownBuckets))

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

			CKeyManager.validateBlindIndexKeyring(keyring)

			const versionSpecs = resolveFieldVersionSpecs(triConfig)

			// Multi-key / multi-version keyring: group candidate tokens by (kid, versionSpec) to avoid invalid array containment
			const searchKids = [
				keyring.activeKid,
				...Object.keys(keyring.keys || {}).filter(k => k !== keyring.activeKid && keyring.keys[k]?.status === 'search-only')
			]

			const branches: string[][] = []
			const branchSignatures = new Set<string>()
			let kidTokensTotal = 0

			for (const kid of searchKids) {
				const keyObj = keyring.keys[kid]?.key
				if (!keyObj) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_KEYRING_INVALID: Missing HMAC key for kid "${kid}" in trigram keyring on field "${fieldName}".`
					)
				}

				for (const spec of versionSpecs) {
					const trigrams = extractTrigrams(queryStr, spec.normalizeOpts)
					const tokensForBranch: string[] = []
					const seen = new Set<string>()

					for (const tri of trigrams) {
						// Intentionally omit `kid` from HMAC input: each kid in IBlindIndexKeyring already uses a distinct HMAC key.
						const tok = await CKeyManager.computeBlindIndex(tri, keyObj, {
							...spec.normalizeOpts,
							field: fieldName,
							type: 'tri',
							...(spec.version !== undefined ? { version: spec.version } : {}),
							...(spec.versionTag !== undefined ? { versionTag: spec.versionTag } : {})
						})
						if (tok && !seen.has(tok)) {
							seen.add(tok)
							tokensForBranch.push(tok)
						}
					}

					if (tokensForBranch.length === 0) {
						throw new Error(
							`[rewriteEncryptedFilters] ERR_BIDX_KEYRING_INVALID: Failed to compute trigram tokens for kid "${kid}" on field "${fieldName}".`
						)
					}

					const signature = tokensForBranch.join('|')
					if (!branchSignatures.has(signature)) {
						branchSignatures.add(signature)
						branches.push(tokensForBranch)
						kidTokensTotal += tokensForBranch.length
					}
				}
			}

			totalCandidatesCount += kidTokensTotal
			if (totalCandidatesCount > maxCandidateTokens) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
				)
			}

			const outSubOp = op === EDataFilterOperator.NotIn ? EDataFilterOperator.NotIn : EDataFilterOperator.Contains

			if (branches.length <= 1) {
				const singleTokens = branches[0]
				if (!singleTokens || singleTokens.length === 0) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_KEYRING_INVALID: Missing trigram tokens for activeKid "${keyring.activeKid}" on field "${fieldName}".`
					)
				}
				if (isDirectDescriptor) {
					return {
						field: targetColumn,
						operator: outSubOp,
						value: singleTokens,
						active: active !== false
					}
				}
				return {
					operator: outSubOp,
					field: {
						[targetColumn]: singleTokens
					},
					active: active !== false
				}
			}

			// For multi-key or multi-version queries, structure as OR across branches so @> applies per key & version
			const orBranches = branches.map(tokens => {
				if (isDirectDescriptor) {
					return {
						field: targetColumn,
						operator: outSubOp,
						value: tokens,
						active: active !== false
					}
				}
				return {
					operator: outSubOp,
					field: {
						[targetColumn]: tokens
					},
					active: active !== false
				}
			})

			return {
				operator: EDataFilterOperator.Or,
				field: orBranches,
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

				const versionSpecs = resolveFieldVersionSpecs(bidxConfig)
				const rawValues: any[] = Array.isArray(rawValue) ? rawValue : (rawValue instanceof Set ? Array.from(rawValue) : [rawValue])
				const tokenCandidates: string[] = []
				const seen = new Set<string>()

				const appendTokens = (tokens: string[]) => {
					for (const t of tokens) {
						if (!seen.has(t)) {
							seen.add(t)
							tokenCandidates.push(t)
						}
					}
				}

				for (const val of rawValues) {
					for (const spec of versionSpecs) {
						const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring, {
							...spec.normalizeOpts,
							field: fieldName,
							type: 'eq',
							...(spec.version !== undefined ? { version: spec.version } : {}),
							...(spec.versionTag !== undefined ? { versionTag: spec.versionTag } : {})
						})
						appendTokens(tokens)

						if (spec.allowLegacyUnscoped) {
							const legacyTokens = await CKeyManager.computeMultiBlindIndex(val, keyring, {
								...spec.normalizeOpts,
								...(spec.version !== undefined ? { version: spec.version } : {}),
								...(spec.versionTag !== undefined ? { versionTag: spec.versionTag } : {})
							})
							appendTokens(legacyTokens)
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
				// Pure shadow bucket field exact equality / membership / negation
				const targetColumn = (typeof bucketConfigEntry === 'object' && 'column' in bucketConfigEntry && bucketConfigEntry.column)
					? bucketConfigEntry.column
					: `${fieldName}_bucket`

				const bucketConfig: TRangeBucketConfig = (typeof bucketConfigEntry === 'object' && 'config' in bucketConfigEntry)
					? bucketConfigEntry.config
					: (bucketConfigEntry as TRangeBucketConfig)

				const knownBuckets = options.knownBuckets?.[fieldName]
				let candidateBuckets: string[]
				try {
					candidateBuckets = Array.from(resolveBucketsForRangeUnchecked(op, rawValue, bucketConfig, knownBuckets))
				} catch (err: any) {
					if (
						isNegation &&
						typeof err?.message === 'string' &&
						err.message.includes('ERR_BUCKET_RANGE_UNBOUNDED')
					) {
						// Coarse bucket negation on an unbounded domain without knownBuckets matches all rows as Stage-1 candidates
						return {
							operator: EDataFilterOperator.And,
							field: [],
							active: active !== false
						}
					}
					throw err
				}

				totalCandidatesCount += candidateBuckets.length
				if (totalCandidatesCount > maxCandidateTokens) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
					)
				}

				const outOp = EDataFilterOperator.In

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

	async function rewriteCriteriaDictionary(
		dict: Record<string, any>,
		defaultOp: any = EDataFilterOperator.Equal,
		active?: boolean
	): Promise<any[]> {
		const rewrittenLeaves: any[] = []
		for (const [key, val] of Object.entries(dict)) {
			if (key === 'active') continue

			const isManaged = Boolean(
				blindIndexFields[key] ||
				trigramFields[key] ||
				rangeBucketFields[key]
			)

			if (isManaged) {
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					if ('operator' in val && ('value' in val || 'target' in val || 'val' in val)) {
						const subOp = val.operator
						const subVal = val.value !== undefined ? val.value : (val.target !== undefined ? val.target : val.val)
						rewrittenLeaves.push(await rewriteLeaf(key, subOp, subVal, val.active !== false && active !== false, false))
					} else {
						const opEntries = Object.entries(val)
						for (const [subOpKey, subOpVal] of opEntries) {
							rewrittenLeaves.push(await rewriteLeaf(key, subOpKey, subOpVal, active !== false, false))
						}
					}
				} else {
					const leafOp = (Array.isArray(val) || val instanceof Set) ? EDataFilterOperator.In : defaultOp
					rewrittenLeaves.push(await rewriteLeaf(key, leafOp, val, active !== false, false))
				}
			} else {
				// Unencrypted field
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					if ('operator' in val && ('value' in val || 'target' in val || 'val' in val)) {
						rewrittenLeaves.push({
							operator: val.operator,
							field: { [key]: val.value !== undefined ? val.value : (val.target !== undefined ? val.target : val.val) },
							active: val.active !== false && active !== false
						})
					} else if ('operator' in val || EDataFilterOperator.And in val || EDataFilterOperator.Or in val || EDataFilterOperator.Nand in val || EDataFilterOperator.Nor in val) {
						rewrittenLeaves.push(await rewriteFilterNode(val))
					} else {
						const opEntries = Object.entries(val)
						for (const [subOpKey, subOpVal] of opEntries) {
							rewrittenLeaves.push({
								operator: subOpKey,
								field: { [key]: subOpVal },
								active: active !== false
							})
						}
					}
				} else {
					rewrittenLeaves.push({
						operator: defaultOp,
						field: { [key]: val },
						active: active !== false
					})
				}
			}
		}
		return rewrittenLeaves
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
				const isNamedFilterMap = Object.values(rawChildren).length > 0 && Object.values(rawChildren).every(
					(v: any) => v && typeof v === 'object' && !Array.isArray(v) && ('operator' in v || 'field' in v)
				)

				if (isNamedFilterMap) {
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

				const rewrittenLeaves = await rewriteCriteriaDictionary(rawChildren, EDataFilterOperator.Equal, active)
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
				const val = item[key]
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					if ('operator' in val && ('value' in val || 'target' in val || 'val' in val)) {
						const subOp = val.operator
						const subVal = val.value !== undefined ? val.value : (val.target !== undefined ? val.target : val.val)
						return rewriteLeaf(key, subOp, subVal, item.active, false)
					}
					const opKeys = Object.keys(val)
					if (opKeys.length === 1) {
						return rewriteLeaf(key, opKeys[0], val[opKeys[0]], item.active, false)
					}
				}
				const leafOp = (Array.isArray(val) || val instanceof Set) ? EDataFilterOperator.In : EDataFilterOperator.Equal
				return rewriteLeaf(key, leafOp, val, item.active, false)
			} else if (leafKeys.length > 1) {
				const hasEncryptedKey = leafKeys.some(k => Boolean(
					blindIndexFields[k] ||
					trigramFields[k] ||
					rangeBucketFields[k]
				))
				if (!hasEncryptedKey) {
					return item
				}
				const rewrittenChildren = await rewriteCriteriaDictionary(item, EDataFilterOperator.Equal, item.active)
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
				const isNamedFilterMap = Object.values(item.field).length > 0 && Object.values(item.field).every(
					(v: any) => v && typeof v === 'object' && !Array.isArray(v) && ('operator' in v || 'field' in v)
				)

				if (isNamedFilterMap) {
					const rewrittenField: Record<string, any> = {}
					for (const [key, sub] of Object.entries(item.field)) {
						rewrittenField[key] = await rewriteFilterNode(sub)
					}
					return {
						...item,
						field: rewrittenField
					}
				}

				const rewrittenChildren = await rewriteCriteriaDictionary(item.field, EDataFilterOperator.Equal, item.active)
				return {
					...item,
					field: rewrittenChildren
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
				const rewrittenChildren = await rewriteCriteriaDictionary(item.field, op ?? EDataFilterOperator.Equal, item.active)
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
		totalCandidateTokens: totalCandidatesCount,
		tokenSchemeId
	}
}
