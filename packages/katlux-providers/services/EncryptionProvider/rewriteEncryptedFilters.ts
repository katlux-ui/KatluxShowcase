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
	IRewrittenEncryptedFilters,
	IResolvedQueryVersionSpec,
	TFilterAstRecord,
	TRewrittenFilterNode,
	IRewritableFieldSpec,
	TBlindIndexOrTrigramConfig
} from './types'
import { CKeyManager } from './CKeyManager'
import {
	BLIND_INDEX_FRAMING_VERSION,
	assertSupportedBlindIndexFraming,
	assertValidBlindIndexSchemeId,
	computeBlindIndexSchemeId,
	parseBlindIndexSchemeId
} from './keyManager/keySignatures'
import { invertFilterOperator, normalizeIndexTerm, resolveEffectiveMinSearchLength } from './searchIndex/searchIndexTypes'
import {
	resolveBucketsForRangeWithCap,
	validateObservedSteppedBuckets,
	validateRangeBucketConfig
} from './rangeBucketing'
import type { INormalizeOptions } from '../utils/normalization'

function isFilterNodeRecord(v: unknown): v is TFilterAstRecord {
	return Boolean(v && typeof v === 'object' && !Array.isArray(v) && ('operator' in v || 'field' in v || 'not' in v))
}

function isCompoundOperator(op: unknown): op is EDataFilterOperator.And | EDataFilterOperator.Or | EDataFilterOperator.Nand | EDataFilterOperator.Nor {
	return (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor
	)
}

function isNotOperator(op: unknown): boolean {
	return typeof op === 'string' && op.toLowerCase().trim() === 'not'
}

function makeMatchAllFilter(active?: boolean): IDataFilter {
	return {
		operator: EDataFilterOperator.And,
		field: [],
		active: active !== false
	}
}

function makeMatchNoneFilter(active?: boolean): IDataFilter {
	return {
		operator: EDataFilterOperator.Nand,
		field: [],
		active: active !== false
	}
}

function isMatchAllFilter(node: unknown): boolean {
	if (!node || typeof node !== 'object') return false
	const rec = node as { operator?: unknown; field?: unknown }
	return (
		rec.operator === EDataFilterOperator.And &&
		Array.isArray(rec.field) &&
		rec.field.length === 0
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
	const effectiveMinSearchLength = resolveEffectiveMinSearchLength(options.minSearchLength)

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

	const rawFields = options.fields as Record<string, IRewritableFieldSpec> | undefined
	if (rawFields && typeof rawFields === 'object') {
		for (const [key, val] of Object.entries(rawFields)) {
			if (!val) continue
			if ((val.blindIndex || val.keyring) && !blindIndexFields[key]) {
				blindIndexFields[key] = val.blindIndex || (val as unknown as IBlindIndexFieldConfig | IBlindIndexKeyring)
			}
			if ((val.trigrams || val.trigramKeyring || val.trigramColumn) && !trigramFields[key]) {
				trigramFields[key] = val.trigrams || {
					keyring: (val.keyring || val.trigramKeyring)!,
					column: val.trigramColumn
				}
			}
			if ((val.rangeBucket || val.rangeBuckets) && !rangeBucketFields[key]) {
				rangeBucketFields[key] = (val.rangeBucket || val.rangeBuckets)!
			}
		}
	}

	const fieldBucketValidationOpts = new Map<string, { allowSensitiveBucket: boolean; sensitivity?: TRangeBucketConfig['sensitivity']; policy?: IEncryptedFilterRewriteOptions['rangeBucketPolicy'] }>()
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
		const sensitivity = isFieldCfg ? (rawEntry as IRangeBucketFieldConfig).sensitivity : undefined
		const valOpts = {
			allowSensitiveBucket,
			sensitivity,
			policy: options.rangeBucketPolicy
		}
		fieldBucketValidationOpts.set(fieldName, valOpts)
		validateRangeBucketConfig(cfg, fieldName, valOpts)
		if (cfg.type === 'stepped' && options.knownBuckets?.[fieldName] !== undefined) {
			validateObservedSteppedBuckets(cfg, options.knownBuckets[fieldName], fieldName, valOpts)
		}
	}

	assertSupportedBlindIndexFraming((options as { framing?: unknown }).framing)

	const createCodedSchemeError = (code: string, message: string): Error & { code: string } => {
		const err = new Error(message) as Error & { code: string }
		err.code = code
		return err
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

	const topLevelAllowedSchemes: string[] = [tokenSchemeId]
	if (options.allowLegacyUnscopedTokens) {
		topLevelAllowedSchemes.push(computeBlindIndexSchemeId({
			...normalizeOpts,
			legacyUnscopedTokens: true
		}))
	}
	if (Array.isArray(options.previousVersions)) {
		for (const prev of options.previousVersions) {
			if (prev && typeof prev === 'object') {
				assertSupportedBlindIndexFraming((prev as { framing?: unknown }).framing)
				const prevScheme = computeBlindIndexSchemeId({
					locale: prev.locale ?? normalizeOpts?.locale,
					asciiFold: prev.asciiFold ?? normalizeOpts?.asciiFold,
					normalizer: prev.normalizer ?? normalizeOpts?.normalizer,
					normalizerId: prev.normalizerId ?? normalizeOpts?.normalizerId,
					legacyUnscopedTokens: Boolean(prev.allowLegacyUnscopedTokens ?? prev.legacyUnscopedTokens)
				})
				if (!topLevelAllowedSchemes.includes(prevScheme)) topLevelAllowedSchemes.push(prevScheme)
			}
		}
	}

	const validateExpectedSchemeProp = (
		expectedScheme: unknown,
		activeScheme: string,
		fieldLabel?: string
	): void => {
		const suffix = fieldLabel ? ` for field "${fieldLabel}"` : ''
		if (expectedScheme === undefined || expectedScheme === null || (typeof expectedScheme === 'string' && expectedScheme.trim() === '')) {
			throw createCodedSchemeError(
				'ERR_BIDX_SCHEME_MISSING',
				`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_MISSING: Persisted blind-index scheme tag${suffix} is missing or empty. Legacy untagged tokens cannot be safely queried against "${activeScheme}". Re-index persisted tokens from AES-GCM ciphertext via reencryptDataset before querying.`
			)
		}
		if (typeof expectedScheme !== 'string') {
			throw createCodedSchemeError(
				'ERR_BIDX_SCHEME_UNKNOWN',
				`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_UNKNOWN: Invalid blind-index scheme tag${suffix}. Expected canonical "${BLIND_INDEX_FRAMING_VERSION}" scheme string. Re-index persisted tokens via reencryptDataset.`
			)
		}
		if (expectedScheme !== activeScheme) {
			const parsed = parseBlindIndexSchemeId(expectedScheme)
			const detail = !parsed
				? ' (unrecognized scheme format)'
				: (parsed.framing !== BLIND_INDEX_FRAMING_VERSION
					? ` (unsupported/legacy framing "${parsed.framing}"; only "${BLIND_INDEX_FRAMING_VERSION}" is supported)`
					: '')
			throw createCodedSchemeError(
				'ERR_BIDX_SCHEME_MISMATCH',
				`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_MISMATCH: Configured blind-index scheme "${activeScheme}"${suffix} does not match expectedTokenScheme "${expectedScheme}"${detail}. Re-index persisted tokens with reencryptDataset before querying with updated normalization, framing, or scope options.`
			)
		}
	}

	const hasTopExpectedScheme = Object.prototype.hasOwnProperty.call(options, 'expectedTokenScheme')
	const hasTopPersistedScheme = Object.prototype.hasOwnProperty.call(options, 'persistedTokenScheme')

	if (hasTopPersistedScheme) {
		assertValidBlindIndexSchemeId(options.persistedTokenScheme, tokenSchemeId, {
			caller: 'rewriteEncryptedFilters',
			allowedSchemes: topLevelAllowedSchemes
		})
	}

	if (hasTopExpectedScheme) {
		validateExpectedSchemeProp(options.expectedTokenScheme, tokenSchemeId)
	}

	const validateFieldSchemes = (
		entries: Record<string, IBlindIndexFieldConfig | ITrigramFieldConfig | IBlindIndexKeyring>
	): void => {
		for (const [fieldName, rawEntry] of Object.entries(entries)) {
			if (!rawEntry || typeof rawEntry !== 'object') continue
			const isFieldCfg = 'keyring' in rawEntry
			const cfg = isFieldCfg ? (rawEntry as Partial<IBlindIndexFieldConfig & ITrigramFieldConfig>) : undefined
			if (cfg) {
				assertSupportedBlindIndexFraming((cfg as { framing?: unknown }).framing)
				if (Array.isArray(cfg.previousVersions)) {
					for (const prev of cfg.previousVersions) {
						if (prev && typeof prev === 'object') {
							assertSupportedBlindIndexFraming((prev as { framing?: unknown }).framing)
						}
					}
				}
			}

			const hasFieldExpected = Boolean(cfg && Object.prototype.hasOwnProperty.call(cfg, 'expectedTokenScheme'))
			const hasFieldPersisted = Boolean(cfg && Object.prototype.hasOwnProperty.call(cfg, 'persistedTokenScheme'))

			if (hasFieldExpected || hasFieldPersisted || options.requireTokenScheme) {
				const fieldNorm: INormalizeOptions = {
					locale: cfg?.locale ?? normalizeOpts?.locale,
					asciiFold: cfg?.asciiFold ?? normalizeOpts?.asciiFold,
					normalizer: cfg?.normalizer ?? normalizeOpts?.normalizer,
					normalizerId: cfg?.normalizerId ?? normalizeOpts?.normalizerId
				}
				const fieldSchemeId = computeBlindIndexSchemeId({
					...fieldNorm,
					legacyUnscopedTokens: false
				})
				const fieldAllowedSchemes: string[] = [fieldSchemeId]
				const fieldAllowUnscoped = Boolean(cfg?.allowLegacyUnscopedTokens ?? options.allowLegacyUnscopedTokens)
				if (fieldAllowUnscoped) {
					fieldAllowedSchemes.push(computeBlindIndexSchemeId({
						...fieldNorm,
						legacyUnscopedTokens: true
					}))
				}
				const fieldPrevList = cfg?.previousVersions ?? options.previousVersions ?? []
				for (const prev of fieldPrevList) {
					if (prev && typeof prev === 'object') {
						const prevScheme = computeBlindIndexSchemeId({
							locale: prev.locale ?? fieldNorm.locale,
							asciiFold: prev.asciiFold ?? fieldNorm.asciiFold,
							normalizer: prev.normalizer ?? fieldNorm.normalizer,
							normalizerId: prev.normalizerId ?? fieldNorm.normalizerId,
							legacyUnscopedTokens: Boolean(prev.allowLegacyUnscopedTokens ?? prev.legacyUnscopedTokens)
						})
						if (!fieldAllowedSchemes.includes(prevScheme)) fieldAllowedSchemes.push(prevScheme)
					}
				}

				if (hasFieldPersisted && cfg) {
					assertValidBlindIndexSchemeId(cfg.persistedTokenScheme, fieldSchemeId, {
						field: fieldName,
						caller: 'rewriteEncryptedFilters',
						allowedSchemes: fieldAllowedSchemes
					})
				}
				if (hasFieldExpected && cfg) {
					validateExpectedSchemeProp(cfg.expectedTokenScheme, fieldSchemeId, fieldName)
				}
				if (options.requireTokenScheme && !hasTopExpectedScheme && !hasTopPersistedScheme && !hasFieldExpected && !hasFieldPersisted) {
					throw createCodedSchemeError(
						'ERR_BIDX_SCHEME_MISSING',
						`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_MISSING: Token scheme verification is required (requireTokenScheme: true), but no expectedTokenScheme or persistedTokenScheme was provided for field "${fieldName}". Persist *_bidx_scheme / *_trigrams_scheme via reencryptDataset and pass the stored scheme when querying.`
					)
				}
			}
		}
	}

	validateFieldSchemes(blindIndexFields)
	validateFieldSchemes(trigramFields)

	if (
		options.requireTokenScheme &&
		!hasTopExpectedScheme &&
		!hasTopPersistedScheme &&
		Object.keys(blindIndexFields).length === 0 &&
		Object.keys(trigramFields).length === 0
	) {
		throw createCodedSchemeError(
			'ERR_BIDX_SCHEME_MISSING',
			`[rewriteEncryptedFilters] ERR_BIDX_SCHEME_MISSING: Token scheme verification is required (requireTokenScheme: true), but no expectedTokenScheme or persistedTokenScheme was provided. Re-index persisted tokens via reencryptDataset and supply the stored scheme.`
		)
	}

	function resolveFieldVersionSpecs(fieldConfig: TBlindIndexOrTrigramConfig): IResolvedQueryVersionSpec[] {
		const isFieldCfg = Boolean(fieldConfig && typeof fieldConfig === 'object' && 'keyring' in fieldConfig)
		const cfg = fieldConfig as Partial<IBlindIndexFieldConfig & ITrigramFieldConfig>
		const baseNorm: INormalizeOptions = {
			locale: (isFieldCfg ? cfg.locale : undefined) ?? normalizeOpts?.locale,
			asciiFold: (isFieldCfg ? cfg.asciiFold : undefined) ?? normalizeOpts?.asciiFold,
			normalizer: (isFieldCfg ? cfg.normalizer : undefined) ?? normalizeOpts?.normalizer,
			normalizerId: (isFieldCfg ? cfg.normalizerId : undefined) ?? normalizeOpts?.normalizerId
		}
		const primaryVersion = isFieldCfg && cfg.version !== undefined ? cfg.version : options.version
		const primaryVersionTag = isFieldCfg && cfg.versionTag !== undefined ? cfg.versionTag : options.versionTag
		const primaryAllowLegacyUnscoped = Boolean(
			(isFieldCfg ? cfg.allowLegacyUnscopedTokens : undefined) ?? options.allowLegacyUnscopedTokens
		)
		const rawPrev: Array<string | number | IBlindIndexVersionConfig> = (
			isFieldCfg && cfg.previousVersions !== undefined
				? cfg.previousVersions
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

	function isLeafApproximateEncrypted(fieldName: string, op: unknown, rawValue: unknown): boolean {
		const bidxConfig = blindIndexFields[fieldName]
		const bidxWithTrigrams = bidxConfig as (IBlindIndexFieldConfig & { trigrams?: ITrigramFieldConfig | IBlindIndexKeyring }) | undefined
		const triConfig = trigramFields[fieldName] || (
			bidxWithTrigrams && (bidxWithTrigrams.trigrams || bidxWithTrigrams.trigramColumn)
				? bidxConfig
				: undefined
		)
		const bucketConfigEntry = rangeBucketFields[fieldName]
		const hasBlindIndex = Boolean(bidxConfig)
		const hasTrigrams = Boolean(triConfig)
		const hasRangeBucket = Boolean(bucketConfigEntry)
		if (!hasBlindIndex && !hasTrigrams && !hasRangeBucket) {
			return false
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
		if (isRangeOp) {
			return hasRangeBucket
		}

		const isScalarInOrNotIn =
			!isBucketOnly &&
			(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn || normOp === 'in' || normOp === 'nin' || normOp === 'notin') &&
			rawValue !== null &&
			rawValue !== undefined &&
			!(Array.isArray(rawValue) || rawValue instanceof Set)

		const isSubstringOp =
			op === EDataFilterOperator.Contains ||
			op === EDataFilterOperator.Like ||
			normOp === 'contains' ||
			normOp === 'like' ||
			isScalarInOrNotIn
		if (isSubstringOp) {
			return hasTrigrams
		}

		if (hasBlindIndex) {
			return false
		}
		return hasRangeBucket
	}

	function criteriaDictHasApproximateEncrypted(dict: Record<string, unknown>, defaultOp: unknown = EDataFilterOperator.Equal): boolean {
		for (const [key, val] of Object.entries(dict)) {
			if (key === 'active') continue
			if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
				const valRec = val as TFilterAstRecord
				if (
					'field' in valRec ||
					EDataFilterOperator.And in valRec ||
					EDataFilterOperator.Or in valRec ||
					EDataFilterOperator.Nand in valRec ||
					EDataFilterOperator.Nor in valRec ||
					'not' in valRec
				) {
					if (subtreeHasApproximateEncryptedFilter(valRec)) return true
				} else if ('operator' in valRec && ('value' in valRec || 'target' in valRec || 'val' in valRec)) {
					const subVal = valRec.value !== undefined ? valRec.value : (valRec.target !== undefined ? valRec.target : valRec.val)
					if (isLeafApproximateEncrypted(key, valRec.operator, subVal)) return true
				} else if ('operator' in valRec) {
					if (subtreeHasApproximateEncryptedFilter(valRec)) return true
				} else {
					for (const [subOpKey, subOpVal] of Object.entries(valRec)) {
						if (isLeafApproximateEncrypted(key, subOpKey, subOpVal)) return true
					}
				}
			} else {
				const leafOp = (Array.isArray(val) || val instanceof Set) ? EDataFilterOperator.In : defaultOp
				if (isLeafApproximateEncrypted(key, leafOp, val)) return true
			}
		}
		return false
	}

	function subtreeHasApproximateEncryptedFilter(node: unknown): boolean {
		if (!node || typeof node !== 'object') return false
		if (Array.isArray(node)) {
			return node.some(child => subtreeHasApproximateEncryptedFilter(child))
		}

		const nodeRec = node as TFilterAstRecord

		// Shorthand NOT
		if (nodeRec.operator === undefined && nodeRec.field === undefined && nodeRec.not !== undefined) {
			return subtreeHasApproximateEncryptedFilter(nodeRec.not)
		}

		// Shorthand compound
		const shortCompound =
			nodeRec[EDataFilterOperator.And] !== undefined ? EDataFilterOperator.And :
			nodeRec[EDataFilterOperator.Or] !== undefined ? EDataFilterOperator.Or :
			nodeRec[EDataFilterOperator.Nand] !== undefined ? EDataFilterOperator.Nand :
			nodeRec[EDataFilterOperator.Nor] !== undefined ? EDataFilterOperator.Nor :
			undefined

		if (nodeRec.operator === undefined && nodeRec.field === undefined && shortCompound !== undefined) {
			const rawChildren = nodeRec[shortCompound]
			if (Array.isArray(rawChildren)) {
				return rawChildren.some(child => subtreeHasApproximateEncryptedFilter(child))
			}
			if (rawChildren && typeof rawChildren === 'object') {
				const rawRec = rawChildren as Record<string, unknown>
				const vals = Object.values(rawRec)
				const isNamedFilterMap = vals.length > 0 && vals.every(isFilterNodeRecord)
				if (isNamedFilterMap) {
					return vals.some(sub => subtreeHasApproximateEncryptedFilter(sub))
				}
				return criteriaDictHasApproximateEncrypted(rawRec, EDataFilterOperator.Equal)
			}
			return false
		}

		// Shorthand leaf / criteria dict
		if (nodeRec.operator === undefined && nodeRec.field === undefined) {
			return criteriaDictHasApproximateEncrypted(nodeRec, EDataFilterOperator.Equal)
		}

		const op = nodeRec.operator
		if (isNotOperator(op)) {
			return subtreeHasApproximateEncryptedFilter(nodeRec.field)
		}

		if (isCompoundOperator(op)) {
			if (Array.isArray(nodeRec.field)) {
				return nodeRec.field.some(child => subtreeHasApproximateEncryptedFilter(child))
			}
			if (nodeRec.field && typeof nodeRec.field === 'object') {
				const fieldRec = nodeRec.field as Record<string, unknown>
				const vals = Object.values(fieldRec)
				const isNamedFilterMap = vals.length > 0 && vals.every(isFilterNodeRecord)
				if (isNamedFilterMap) {
					return vals.some(sub => subtreeHasApproximateEncryptedFilter(sub))
				}
				return criteriaDictHasApproximateEncrypted(fieldRec, EDataFilterOperator.Equal)
			}
			return false
		}

		if (
			nodeRec.field &&
			typeof nodeRec.field === 'object' &&
			(
				'operator' in nodeRec.field ||
				EDataFilterOperator.And in nodeRec.field ||
				EDataFilterOperator.Or in nodeRec.field ||
				EDataFilterOperator.Nand in nodeRec.field ||
				EDataFilterOperator.Nor in nodeRec.field ||
				'not' in nodeRec.field
			)
		) {
			return subtreeHasApproximateEncryptedFilter(nodeRec.field)
		}

		if (typeof nodeRec.field === 'string') {
			const val = nodeRec.value !== undefined ? nodeRec.value : (nodeRec.val !== undefined ? nodeRec.val : nodeRec.target)
			return isLeafApproximateEncrypted(nodeRec.field, op ?? EDataFilterOperator.Equal, val)
		}

		if (nodeRec.field && typeof nodeRec.field === 'object') {
			return criteriaDictHasApproximateEncrypted(nodeRec.field as Record<string, unknown>, op ?? EDataFilterOperator.Equal)
		}

		return false
	}

	async function rewriteLeaf(
		fieldName: string,
		op: unknown,
		rawValue: unknown,
		active?: boolean,
		isDirectDescriptor?: boolean,
		negated = false
	): Promise<TRewrittenFilterNode> {
		const bidxConfig = blindIndexFields[fieldName]
		const bidxWithTrigrams = bidxConfig as (IBlindIndexFieldConfig & { trigrams?: ITrigramFieldConfig | IBlindIndexKeyring }) | undefined
		const triConfig = trigramFields[fieldName] || (
			bidxWithTrigrams && (bidxWithTrigrams.trigrams || bidxWithTrigrams.trigramColumn)
				? bidxConfig
				: undefined
		)
		const bucketConfigEntry = rangeBucketFields[fieldName]

		const hasBlindIndex = Boolean(bidxConfig)
		const hasTrigrams = Boolean(triConfig)
		const hasRangeBucket = Boolean(bucketConfigEntry)

		// Unencrypted field: pass through unchanged (or invert when under De Morgan negation)
		if (!hasBlindIndex && !hasTrigrams && !hasRangeBucket) {
			if (negated) {
				const inverted = invertFilterOperator(op)
				if (inverted !== null) {
					if (isDirectDescriptor) {
						return {
							field: fieldName,
							operator: inverted,
							value: rawValue,
							active: active !== false
						}
					}
					return {
						operator: inverted,
						field: { [fieldName]: rawValue },
						active: active !== false
					}
				}
				const positiveLeaf = isDirectDescriptor
					? {
						field: fieldName,
						operator: op,
						value: rawValue,
						active: active !== false
					}
					: {
						operator: op,
						field: { [fieldName]: rawValue },
						active: active !== false
					}
				return {
					operator: EDataFilterOperator.Nor,
					field: [positiveLeaf],
					active: active !== false
				}
			}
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

		const isInOrNotInOp =
			op === EDataFilterOperator.In ||
			op === EDataFilterOperator.NotIn ||
			normOp === 'in' ||
			normOp === 'nin' ||
			normOp === 'notin'

		const isScalarNullInOrNotIn =
			isInOrNotInOp &&
			(rawValue === null || rawValue === undefined)

		const isScalarInOrNotIn =
			!isBucketOnly &&
			isInOrNotInOp &&
			!isScalarNullInOrNotIn &&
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

		// ── 0. Scalar null / undefined with in / nin (matches filterLogic.compareIn & CSearchIndex) ──
		if (isScalarNullInOrNotIn) {
			const isInOp = op === EDataFilterOperator.In || normOp === 'in'
			const effectivelyMatchAll = negated ? isInOp : !isInOp
			return effectivelyMatchAll ? makeMatchAllFilter(active) : makeMatchNoneFilter(active)
		}

		// ── 1. Range Operators (<, <=, >, >=, between) ──────────────────────────
		if (isRangeOp) {
			if (!hasRangeBucket) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on encrypted field '${fieldName}'. Range queries require a shadow bucket configuration (TASK-031). Plaintext fallback queries on blind-indexed columns are prohibited.`
				)
			}

			if (negated) {
				// Shadow buckets are a coarse candidate superset (boundary buckets contain both matching and non-matching
				// values, and null/missing values have no bucket). Negating a bucket filter turns the superset into a
				// subset and drops valid rows; emit a match-all candidate filter so Stage-2 verification decides accurately.
				return makeMatchAllFilter(active)
			}

			const targetColumn = (typeof bucketConfigEntry === 'object' && 'column' in bucketConfigEntry && bucketConfigEntry.column)
				? bucketConfigEntry.column
				: `${fieldName}_bucket`

			const bucketConfig: TRangeBucketConfig = (typeof bucketConfigEntry === 'object' && 'config' in bucketConfigEntry)
				? bucketConfigEntry.config
				: (bucketConfigEntry as TRangeBucketConfig)

			const knownBuckets = options.knownBuckets?.[fieldName]
			const candidateBuckets = Array.from(
				resolveBucketsForRangeWithCap(
					String(op ?? ''),
					rawValue,
					bucketConfig,
					knownBuckets,
					fieldName,
					fieldBucketValidationOpts.get(fieldName),
					knownBuckets !== undefined
				)
			)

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

			const isScalarNotIn =
				isScalarInOrNotIn &&
				(op === EDataFilterOperator.NotIn || normOp === 'nin' || normOp === 'notin')
			const effectivelyNegated = negated !== isScalarNotIn
			if (effectivelyNegated) {
				// Trigram containment is a candidate superset; negating it turns the superset into a subset and
				// drops valid non-matching rows that happen to share trigrams. Emit a match-all Stage-1 filter
				// so Stage-2 candidate verification accurately filters decrypted rows without data loss.
				return makeMatchAllFilter(active)
			}

			const keyring: IBlindIndexKeyring = typeof triConfig === 'object' && 'keyring' in triConfig
				? triConfig.keyring
				: (triConfig as IBlindIndexKeyring)

			const targetColumn = typeof triConfig === 'object' && 'column' in triConfig && triConfig.column
				? triConfig.column
				: (typeof triConfig === 'object' && (triConfig as IBlindIndexFieldConfig).trigramColumn
					? (triConfig as IBlindIndexFieldConfig).trigramColumn!
					: `${fieldName}_trigrams`)

			const versionSpecs = resolveFieldVersionSpecs(triConfig)
			const primaryNormalized = normalizeIndexTerm(rawValue, versionSpecs[0]?.normalizeOpts)
			if (primaryNormalized.length < effectiveMinSearchLength) {
				throw new Error(
					`[rewriteEncryptedFilters] ERR_TRIGRAM_QUERY_TOO_SHORT: Substring query on '${fieldName}' must be at least ${effectiveMinSearchLength} characters after normalization.`
				)
			}

			CKeyManager.validateBlindIndexKeyring(keyring)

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
					const normalizedQuery = spec === versionSpecs[0]
						? primaryNormalized
						: normalizeIndexTerm(rawValue, spec.normalizeOpts)
					if (normalizedQuery.length < effectiveMinSearchLength) {
						continue
					}
					const trigrams: string[] = []
					const seenTrigrams = new Set<string>()
					for (let i = 0; i <= normalizedQuery.length - 3; i++) {
						const tri = normalizedQuery.slice(i, i + 3)
						if (!seenTrigrams.has(tri)) {
							seenTrigrams.add(tri)
							trigrams.push(tri)
						}
					}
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

			const outSubOp = EDataFilterOperator.Contains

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
			const makeColumnLeaf = (
				column: string,
				leafOp: EDataFilterOperator,
				value: unknown
			): TRewrittenFilterNode => {
				if (isDirectDescriptor) {
					return {
						field: column,
						operator: leafOp,
						value,
						active: active !== false
					}
				}
				return {
					operator: leafOp,
					field: {
						[column]: value
					},
					active: active !== false
				}
			}

			const rawValues: unknown[] = Array.isArray(rawValue)
				? rawValue
				: (rawValue instanceof Set ? Array.from(rawValue) : [rawValue])
			const hasNull = rawValues.some(v => v === null || v === undefined)
			const nonNullValues = rawValues.filter(v => v !== null && v !== undefined)
			const effectivelyEquality = negated ? isNegation : isEquality

			if (hasBlindIndex && bidxConfig) {
				const keyring: IBlindIndexKeyring = typeof bidxConfig === 'object' && 'keyring' in bidxConfig
					? bidxConfig.keyring
					: (bidxConfig as IBlindIndexKeyring)

				const targetColumn = typeof bidxConfig === 'object' && 'column' in bidxConfig && bidxConfig.column
					? bidxConfig.column
					: `${fieldName}_bidx`

				const versionSpecs = resolveFieldVersionSpecs(bidxConfig)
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

				for (const val of nonNullValues) {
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

				if (hasNull) {
					if (tokenCandidates.length === 0) {
						return makeColumnLeaf(
							targetColumn,
							effectivelyEquality ? EDataFilterOperator.Equal : EDataFilterOperator.NotEqual,
							null
						)
					}
					if (effectivelyEquality) {
						return {
							operator: EDataFilterOperator.Or,
							field: [
								makeColumnLeaf(targetColumn, EDataFilterOperator.In, tokenCandidates),
								makeColumnLeaf(targetColumn, EDataFilterOperator.Equal, null)
							],
							active: active !== false
						}
					}
					return {
						operator: EDataFilterOperator.And,
						field: [
							makeColumnLeaf(targetColumn, EDataFilterOperator.NotIn, tokenCandidates),
							makeColumnLeaf(targetColumn, EDataFilterOperator.NotEqual, null)
						],
						active: active !== false
					}
				}

				const outOp = effectivelyEquality ? EDataFilterOperator.In : EDataFilterOperator.NotIn
				return makeColumnLeaf(targetColumn, outOp, tokenCandidates)
			}

			if (hasRangeBucket) {
				const targetColumn = (typeof bucketConfigEntry === 'object' && 'column' in bucketConfigEntry && bucketConfigEntry.column)
					? bucketConfigEntry.column
					: `${fieldName}_bucket`

				const bucketConfig: TRangeBucketConfig = (typeof bucketConfigEntry === 'object' && 'config' in bucketConfigEntry)
					? bucketConfigEntry.config
					: (bucketConfigEntry as TRangeBucketConfig)

				const knownBuckets = options.knownBuckets?.[fieldName]

				if (hasNull) {
					if (nonNullValues.length === 0) {
						return makeColumnLeaf(
							targetColumn,
							effectivelyEquality ? EDataFilterOperator.Equal : EDataFilterOperator.NotEqual,
							null
						)
					}
					if (!effectivelyEquality) {
						// Coarse buckets cannot safely exclude non-null bucket members, but null rows can be excluded.
						return makeColumnLeaf(targetColumn, EDataFilterOperator.NotEqual, null)
					}
					const candidateBuckets = Array.from(
						resolveBucketsForRangeWithCap(
							EDataFilterOperator.In,
							nonNullValues,
							bucketConfig,
							knownBuckets,
							fieldName,
							fieldBucketValidationOpts.get(fieldName),
							knownBuckets !== undefined
						)
					)
					totalCandidatesCount += candidateBuckets.length
					if (totalCandidatesCount > maxCandidateTokens) {
						throw new Error(
							`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
						)
					}
					if (candidateBuckets.length === 0) {
						return makeColumnLeaf(targetColumn, EDataFilterOperator.Equal, null)
					}
					return {
						operator: EDataFilterOperator.Or,
						field: [
							makeColumnLeaf(targetColumn, EDataFilterOperator.In, candidateBuckets),
							makeColumnLeaf(targetColumn, EDataFilterOperator.Equal, null)
						],
						active: active !== false
					}
				}

				// Pure shadow bucket field exact equality / membership / negation
				if (negated && isEquality) {
					// Negating a coarse bucket equality/in predicate cannot safely exclude values in the same bucket or null values.
					return makeMatchAllFilter(active)
				}

				const effectiveBucketOp = negated && isNegation
					? (op === EDataFilterOperator.NotIn || normOp === 'nin' || normOp === 'notin'
						? EDataFilterOperator.In
						: EDataFilterOperator.Equal)
					: op

				let candidateBuckets: string[]
				try {
					candidateBuckets = Array.from(
						resolveBucketsForRangeWithCap(
							String(effectiveBucketOp ?? ''),
							rawValue,
							bucketConfig,
							knownBuckets,
							fieldName,
							fieldBucketValidationOpts.get(fieldName),
							knownBuckets !== undefined
						)
					)
				} catch (err: unknown) {
					if (
						isNegation &&
						!negated &&
						err instanceof Error &&
						err.message.includes('ERR_BUCKET_RANGE_UNBOUNDED')
					) {
						// Coarse bucket negation on an unbounded domain without knownBuckets matches all rows as Stage-1 candidates
						return makeMatchAllFilter(active)
					}
					throw err
				}

				totalCandidatesCount += candidateBuckets.length
				if (totalCandidatesCount > maxCandidateTokens) {
					throw new Error(
						`[rewriteEncryptedFilters] ERR_BIDX_TOO_MANY_CANDIDATES: Total candidate tokens (${totalCandidatesCount}) exceeded maximum limit (${maxCandidateTokens}).`
					)
				}

				return makeColumnLeaf(targetColumn, EDataFilterOperator.In, candidateBuckets)
			}
		}

		// ── 4. Unsupported Operator on Encrypted Field ────────────────────────
		throw new Error(
			`[rewriteEncryptedFilters] ERR_BIDX_UNSUPPORTED_OPERATOR: Operator '${String(op)}' is not supported on blind index field '${fieldName}'. Blind indexes only support exact equality and set membership ('==', '!=', 'in', 'nin'). Plaintext fallback queries on blind-indexed columns are prohibited.`
		)
	}

	async function rewriteCriteriaDictionary(
		dict: Record<string, unknown>,
		defaultOp: unknown = EDataFilterOperator.Equal,
		active?: boolean,
		negated = false
	): Promise<unknown[]> {
		const rewrittenLeaves: unknown[] = []
		for (const [key, val] of Object.entries(dict)) {
			if (key === 'active') continue

			const isManaged = Boolean(
				blindIndexFields[key] ||
				trigramFields[key] ||
				rangeBucketFields[key]
			)

			if (isManaged || negated) {
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					const valRec = val as TFilterAstRecord
					if ('operator' in valRec && ('value' in valRec || 'target' in valRec || 'val' in valRec)) {
						const subOp = valRec.operator
						const subVal = valRec.value !== undefined ? valRec.value : (valRec.target !== undefined ? valRec.target : valRec.val)
						rewrittenLeaves.push(await rewriteLeaf(key, subOp, subVal, valRec.active !== false && active !== false, false, negated))
					} else if (
						!isManaged &&
						('operator' in valRec || EDataFilterOperator.And in valRec || EDataFilterOperator.Or in valRec || EDataFilterOperator.Nand in valRec || EDataFilterOperator.Nor in valRec || 'not' in valRec)
					) {
						rewrittenLeaves.push(await rewriteFilterNode(valRec, negated))
					} else {
						const opEntries = Object.entries(valRec)
						for (const [subOpKey, subOpVal] of opEntries) {
							rewrittenLeaves.push(await rewriteLeaf(key, subOpKey, subOpVal, active !== false, false, negated))
						}
					}
				} else {
					const leafOp = (Array.isArray(val) || val instanceof Set) ? EDataFilterOperator.In : defaultOp
					rewrittenLeaves.push(await rewriteLeaf(key, leafOp, val, active !== false, false, negated))
				}
			} else {
				// Unencrypted field in positive context
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					const valRec = val as TFilterAstRecord
					if ('operator' in valRec && ('value' in valRec || 'target' in valRec || 'val' in valRec)) {
						rewrittenLeaves.push({
							operator: valRec.operator,
							field: { [key]: valRec.value !== undefined ? valRec.value : (valRec.target !== undefined ? valRec.target : valRec.val) },
							active: valRec.active !== false && active !== false
						})
					} else if ('operator' in valRec || EDataFilterOperator.And in valRec || EDataFilterOperator.Or in valRec || EDataFilterOperator.Nand in valRec || EDataFilterOperator.Nor in valRec || 'not' in valRec) {
						rewrittenLeaves.push(await rewriteFilterNode(valRec, false))
					} else {
						const opEntries = Object.entries(valRec)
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

	async function rewriteCompoundNode(
		compoundOp: EDataFilterOperator,
		rawChildren: unknown,
		active: boolean,
		negated: boolean,
		baseItem: TFilterAstRecord,
		shorthandKey?: EDataFilterOperator
	): Promise<TRewrittenFilterNode> {
		let outOp: EDataFilterOperator = compoundOp
		let childNegated = false
		let isDeMorgan = false

		if (negated) {
			isDeMorgan = true
			if (compoundOp === EDataFilterOperator.And) {
				outOp = EDataFilterOperator.Or
				childNegated = true
			} else if (compoundOp === EDataFilterOperator.Or) {
				outOp = EDataFilterOperator.And
				childNegated = true
			} else if (compoundOp === EDataFilterOperator.Nand) {
				outOp = EDataFilterOperator.And
				childNegated = false
			} else {
				// Nor
				outOp = EDataFilterOperator.Or
				childNegated = false
			}
		} else if (
			(compoundOp === EDataFilterOperator.Nand || compoundOp === EDataFilterOperator.Nor) &&
			subtreeHasApproximateEncryptedFilter(rawChildren)
		) {
			// Negated compound containing approximate (trigram/range-bucket) encrypted leaves:
			// apply De Morgan's Law so candidate supersets are never negated into subsets.
			isDeMorgan = true
			outOp = compoundOp === EDataFilterOperator.Nor ? EDataFilterOperator.And : EDataFilterOperator.Or
			childNegated = true
		}

		const finalizeDeMorgan = (children: unknown[]): TRewrittenFilterNode => {
			if (outOp === EDataFilterOperator.Or) {
				if (children.some(isMatchAllFilter)) {
					return makeMatchAllFilter(active)
				}
				return {
					operator: EDataFilterOperator.Or,
					field: children,
					active
				}
			}
			const filtered = children.filter(c => !isMatchAllFilter(c))
			if (filtered.length === 0) {
				return makeMatchAllFilter(active)
			}
			return {
				operator: EDataFilterOperator.And,
				field: filtered,
				active
			}
		}

		if (Array.isArray(rawChildren)) {
			const rewrittenChildren = await Promise.all(
				rawChildren.map(child => rewriteFilterNode(child, childNegated))
			)
			if (isDeMorgan) {
				return finalizeDeMorgan(rewrittenChildren)
			}
			if (outOp === EDataFilterOperator.Or && rewrittenChildren.some(isMatchAllFilter)) {
				return makeMatchAllFilter(active)
			}
			if (shorthandKey) {
				return {
					...baseItem,
					operator: outOp,
					field: rewrittenChildren,
					[shorthandKey]: rewrittenChildren,
					active
				}
			}
			return {
				...baseItem,
				field: rewrittenChildren
			}
		}

		if (rawChildren && typeof rawChildren === 'object') {
			const rawRec = rawChildren as Record<string, unknown>
			const vals = Object.values(rawRec)
			const isNamedFilterMap = vals.length > 0 && vals.every(isFilterNodeRecord)

			if (isNamedFilterMap) {
				if (isDeMorgan) {
					const rewrittenChildren = await Promise.all(
						vals.map(sub => rewriteFilterNode(sub, childNegated))
					)
					return finalizeDeMorgan(rewrittenChildren)
				}
				const rewrittenField: Record<string, unknown> = {}
				for (const [key, sub] of Object.entries(rawRec)) {
					rewrittenField[key] = await rewriteFilterNode(sub, childNegated)
				}
				if (outOp === EDataFilterOperator.Or && Object.values(rewrittenField).some(isMatchAllFilter)) {
					return makeMatchAllFilter(active)
				}
				if (shorthandKey) {
					return {
						...baseItem,
						operator: outOp,
						field: rewrittenField,
						[shorthandKey]: rewrittenField,
						active
					}
				}
				return {
					...baseItem,
					field: rewrittenField
				}
			}

			const rewrittenLeaves = await rewriteCriteriaDictionary(rawRec, EDataFilterOperator.Equal, active, childNegated)
			if (isDeMorgan) {
				return finalizeDeMorgan(rewrittenLeaves)
			}
			if (outOp === EDataFilterOperator.Or && rewrittenLeaves.some(isMatchAllFilter)) {
				return makeMatchAllFilter(active)
			}
			if (shorthandKey) {
				return {
					...baseItem,
					operator: outOp,
					field: rewrittenLeaves,
					[shorthandKey]: rewrittenLeaves,
					active
				}
			}
			return {
				...baseItem,
				field: rewrittenLeaves
			}
		}

		return baseItem
	}

	async function rewriteFilterNode(item: unknown, negated = false): Promise<unknown> {
		if (!item || typeof item !== 'object') {
			return item
		}

		if (Array.isArray(item)) {
			return Promise.all(item.map(child => rewriteFilterNode(child, negated)))
		}

		const itemRec = item as TFilterAstRecord
		const itemActive = typeof itemRec.active === 'boolean' ? itemRec.active : undefined

		// ── Shorthand NOT Filter ({ not: ... }) ────────────────────────────────
		if (itemRec.operator === undefined && itemRec.field === undefined && itemRec.not !== undefined) {
			return rewriteFilterNode(itemRec.not, !negated)
		}

		// ── Shorthand Compound Filter ({ and: [...] }, { or: [...] }, { nand: [...] }, { nor: [...] }) ──
		const compoundOp =
			itemRec[EDataFilterOperator.And] !== undefined ? EDataFilterOperator.And :
			itemRec[EDataFilterOperator.Or] !== undefined ? EDataFilterOperator.Or :
			itemRec[EDataFilterOperator.Nand] !== undefined ? EDataFilterOperator.Nand :
			itemRec[EDataFilterOperator.Nor] !== undefined ? EDataFilterOperator.Nor :
			undefined

		if (itemRec.operator === undefined && itemRec.field === undefined && compoundOp !== undefined) {
			return rewriteCompoundNode(compoundOp, itemRec[compoundOp], itemRec.active !== false, negated, itemRec, compoundOp)
		}

		// ── Shorthand Leaf: { email: 'alice@example.com' } ─────────────────────
		if (itemRec.operator === undefined && itemRec.field === undefined) {
			const leafKeys = Object.keys(itemRec).filter(k => k !== 'active')
			if (leafKeys.length === 1) {
				const key = leafKeys[0]
				const isManaged = Boolean(
					blindIndexFields[key] ||
					trigramFields[key] ||
					rangeBucketFields[key]
				)
				if (!isManaged && !negated) {
					return itemRec
				}
				const val = itemRec[key]
				if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !(val instanceof RegExp) && !(val instanceof Set)) {
					const valRec = val as TFilterAstRecord
					if ('operator' in valRec && ('value' in valRec || 'target' in valRec || 'val' in valRec)) {
						const subOp = valRec.operator
						const subVal = valRec.value !== undefined ? valRec.value : (valRec.target !== undefined ? valRec.target : valRec.val)
						return rewriteLeaf(key, subOp, subVal, itemActive, false, negated)
					}
					const opKeys = Object.keys(valRec)
					if (opKeys.length === 1) {
						return rewriteLeaf(key, opKeys[0], valRec[opKeys[0]], itemActive, false, negated)
					}
				}
				const leafOp = (Array.isArray(val) || val instanceof Set) ? EDataFilterOperator.In : EDataFilterOperator.Equal
				return rewriteLeaf(key, leafOp, val, itemActive, false, negated)
			} else if (leafKeys.length > 1) {
				const hasEncryptedKey = leafKeys.some(k => Boolean(
					blindIndexFields[k] ||
					trigramFields[k] ||
					rangeBucketFields[k]
				))
				if (!hasEncryptedKey && !negated) {
					return itemRec
				}
				const rewrittenChildren = await rewriteCriteriaDictionary(itemRec, EDataFilterOperator.Equal, itemActive, negated)
				if (negated) {
					if (rewrittenChildren.some(isMatchAllFilter)) {
						return makeMatchAllFilter(itemActive)
					}
					return {
						operator: EDataFilterOperator.Or,
						field: rewrittenChildren,
						active: itemRec.active !== false
					}
				}
				return {
					operator: EDataFilterOperator.And,
					field: rewrittenChildren,
					active: itemRec.active !== false
				}
			}
		}

		const op = itemRec.operator

		// ── Explicit NOT Filter ({ operator: 'not', field: ... }) ──────────────
		if (isNotOperator(op)) {
			return rewriteFilterNode(itemRec.field, !negated)
		}

		// ── Logical Compound Filter (and, or, nand, nor) ───────────────────────
		if (isCompoundOperator(op)) {
			return rewriteCompoundNode(op, itemRec.field, itemRec.active !== false, negated, itemRec)
		}

		// ── Nested Filter Object: { operator: '==', field: { operator: ... } } ──
		if (
			itemRec.field &&
			typeof itemRec.field === 'object' &&
			(
				'operator' in itemRec.field ||
				EDataFilterOperator.And in itemRec.field ||
				EDataFilterOperator.Or in itemRec.field ||
				EDataFilterOperator.Nand in itemRec.field ||
				EDataFilterOperator.Nor in itemRec.field ||
				'not' in itemRec.field
			)
		) {
			if (negated) {
				return rewriteFilterNode(itemRec.field, true)
			}
			return {
				...itemRec,
				field: await rewriteFilterNode(itemRec.field, false)
			}
		}

		// ── Direct Field Descriptor: { field: 'email', operator: '==', value: ... }
		if (typeof itemRec.field === 'string') {
			const isManaged = Boolean(
				blindIndexFields[itemRec.field] ||
				trigramFields[itemRec.field] ||
				rangeBucketFields[itemRec.field]
			)
			if (!isManaged && !negated) {
				// Unencrypted field: pass through unchanged
				return itemRec
			}
			const val = itemRec.value !== undefined ? itemRec.value : (itemRec.val !== undefined ? itemRec.val : itemRec.target)
			return rewriteLeaf(itemRec.field, op ?? EDataFilterOperator.Equal, val, itemActive, true, negated)
		}

		// ── Standard Katlux Filter: { operator: '==', field: { email: ... } } ───
		if (itemRec.field && typeof itemRec.field === 'object') {
			const fieldRec = itemRec.field as Record<string, unknown>
			const keys = Object.keys(fieldRec)
			if (keys.length === 1) {
				const key = keys[0]
				const isManaged = Boolean(
					blindIndexFields[key] ||
					trigramFields[key] ||
					rangeBucketFields[key]
				)
				if (!isManaged && !negated) {
					// Unencrypted field: pass through unchanged
					return itemRec
				}
				return rewriteLeaf(key, op ?? EDataFilterOperator.Equal, fieldRec[key], itemActive, false, negated)
			} else if (keys.length > 1) {
				const hasEncryptedKey = keys.some(k => Boolean(
					blindIndexFields[k] ||
					trigramFields[k] ||
					rangeBucketFields[k]
				))
				if (!hasEncryptedKey && !negated) {
					// Unencrypted fields: pass through unchanged
					return itemRec
				}
				// Expand multi-key fields into an AND (or OR under negation) compound filter
				const rewrittenChildren = await rewriteCriteriaDictionary(fieldRec, op ?? EDataFilterOperator.Equal, itemActive, negated)
				if (negated) {
					if (rewrittenChildren.some(isMatchAllFilter)) {
						return makeMatchAllFilter(itemActive)
					}
					return {
						operator: EDataFilterOperator.Or,
						field: rewrittenChildren,
						active: itemRec.active !== false
					}
				}
				return {
					operator: EDataFilterOperator.And,
					field: rewrittenChildren,
					active: itemRec.active !== false
				}
			}
		}

		return itemRec
	}

	const rewritten = (Array.isArray(filters)
		? await Promise.all(filters.map(f => rewriteFilterNode(f)))
		: await rewriteFilterNode(filters)) as IDataFilter | IDataFilter[]

	return {
		filters: rewritten,
		totalCandidateTokens: totalCandidatesCount,
		tokenSchemeId
	}
}
