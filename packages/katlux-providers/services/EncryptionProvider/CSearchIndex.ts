import type {
	IDataFilter,
	TDataRow,
	TKeyProvider,
	ISearchIndexOptions,
	ISearchIndexRowEntry,
	ISearchIndexCompactEntry,
	ISearchIndexEvalContext,
	IBucketOccupancyCheckResult
} from '../types'
import type { IBlindIndexOptions, TRangeBucketConfig, IRangeBucketValidationOptions } from './types'
import { CKeyManager } from './CKeyManager'
import {
	assertValidBlindIndexSchemeId,
	computeBlindIndexSchemeId,
	validateStoredBlindIndexTokenMetadata
} from './keyManager/keySignatures'
import { getLruCacheEntry, setLruCacheEntry } from './cryptoUtils'
import { normalizeFilter, evaluateFilter } from '../utils/filterLogic'
import {
	computeRangeBucket,
	computeRangeBucketUnchecked,
	evaluateBucketOccupancy,
	getSteppedBucketRange,
	resolveBucketsForRange,
	resolveBucketsForRangeUnchecked,
	resolveSteppedBucketCapParams,
	validateObservedSteppedBuckets,
	validateRangeBucketConfig,
	validateRangeBucketPolicy
} from './rangeBucketing'
import {
	normalizeIndexTerm,
	extractTrigrams,
	filterRequiresPostVerification
} from './searchIndex/searchIndexTypes'
import {
	compileSearchFilterEvaluator,
	evaluateSearchField
} from './searchIndex/searchIndexEvaluator'

export {
	normalizeIndexTerm,
	extractTrigrams,
	SEARCH_FILTER_NOT_OPERATOR,
	invertFilterOperator,
	negateFilterNode,
	type ISearchFilterNotNode,
	type ISearchFilterCompoundNode,
	type TSearchFilterNode,
	type ISearchIndexOptions,
	type ISearchIndexRowEntry,
	type ISearchIndexCompactEntry,
	type ISearchIndexEvalContext
} from './searchIndex/searchIndexTypes'

export const DEFAULT_SEARCH_INDEX_TOKEN_CACHE_MAX_SIZE = 16_384
export const DEFAULT_SEARCH_INDEX_CHUNK_SIZE = 100

/**
 * CSearchIndex provides deterministic blind indexing (HMAC-SHA256) and trigram token sets
 * for client-side privacy-preserving searching and filtering across encrypted fields without decryption.
 */
export class CSearchIndex {
	private _hmacKey?: CryptoKey
	private _rawKeyMaterial?: TKeyProvider
	private _index = new WeakMap<object, Record<string, ISearchIndexCompactEntry>>()
	private _tokenToId = new Map<string, number>()
	private _idToToken: string[] = ['']
	private _trigramTokenCache = new Map<string, string>()
	private _termTokenCache = new Map<string, string>()
	private _inflightTokenCache = new Map<string, Promise<string>>()
	private _keyEpoch = 0
	private _maxTokenCacheSize: number = DEFAULT_SEARCH_INDEX_TOKEN_CACHE_MAX_SIZE
	private _indexedFields: Set<string>
	private _baseFields: Set<string>
	private _blindIndexFields?: Set<string>
	private _trigramFields?: Set<string>
	private _explicitTokenFieldSelection: boolean = false
	private _fieldBuckets = new Map<string, Set<string>>()
	private _bucketToRows = new Map<string, Map<string, Set<TDataRow>>>()
	private _steppedObservedBounds = new Map<string, { minLower?: number; maxLower?: number; warned: boolean }>()
	private _decryptedRowResolver?: (row: TDataRow) => unknown
	public minSearchLength: number = 3
	public options: ISearchIndexOptions

	constructor(keyMaterial: TKeyProvider, fields: string[] = [], options?: ISearchIndexOptions) {
		if (!keyMaterial) {
			throw new Error('[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY: CSearchIndex requires a dedicated HMAC key.')
		}
		this._rawKeyMaterial = keyMaterial
		this._baseFields = new Set(fields)
		this._indexedFields = new Set(fields)
		this.options = options || {}
		if (typeof options?.maxTokenCacheSize === 'number' && Number.isFinite(options.maxTokenCacheSize) && options.maxTokenCacheSize >= 0) {
			this._maxTokenCacheSize = Math.floor(options.maxTokenCacheSize)
		}
		if (options?.blindIndexFields !== undefined || options?.trigramFields !== undefined) {
			this._explicitTokenFieldSelection = true
			this._blindIndexFields = new Set((options.blindIndexFields ?? []).filter((f): f is string => typeof f === 'string' && f.length > 0))
			this._trigramFields = new Set((options.trigramFields ?? []).filter((f): f is string => typeof f === 'string' && f.length > 0))
			for (const f of this._blindIndexFields) {
				this._indexedFields.add(f)
			}
			for (const f of this._trigramFields) {
				this._indexedFields.add(f)
			}
		}
		if (options?.minSearchLength !== undefined) {
			this.minSearchLength = options.minSearchLength
		}
		if (options) {
			const expectedScheme = this._getExpectedSchemeId(false)
			const allowedSchemes = this._getAllowedSchemes()
			if (Object.prototype.hasOwnProperty.call(options, 'persistedTokenScheme')) {
				assertValidBlindIndexSchemeId(options.persistedTokenScheme, expectedScheme, {
					caller: 'CSearchIndex',
					allowedSchemes
				})
			}
			if (Object.prototype.hasOwnProperty.call(options, 'expectedTokenScheme')) {
				assertValidBlindIndexSchemeId(options.expectedTokenScheme, expectedScheme, {
					caller: 'CSearchIndex',
					allowedSchemes
				})
			}
		}
		validateRangeBucketPolicy(options?.rangeBucketPolicy)
		const rangeBuckets: Record<string, TRangeBucketConfig> | undefined =
			options?.rangeBuckets || options?.shadowBuckets
		if (rangeBuckets) {
			for (const [f, cfg] of Object.entries(rangeBuckets)) {
				validateRangeBucketConfig(cfg, f, {
					allowSensitiveBucket: options?.allowSensitiveBucket,
					policy: options?.rangeBucketPolicy
				})
				this._indexedFields.add(f)
			}
		}
	}

	get indexedFields(): readonly string[] {
		return Array.from(this._indexedFields)
	}

	setFields(fields: string[]): void {
		this._explicitTokenFieldSelection = false
		this._blindIndexFields = undefined
		this._trigramFields = undefined
		this._baseFields = new Set(fields)
		this._indexedFields = new Set(fields)
	}

	isFieldIndexed(field: string): boolean {
		if (this._explicitTokenFieldSelection) {
			return this._indexedFields.has(field)
		}
		return this._indexedFields.size === 0 || this._indexedFields.has(field)
	}

	isFieldBlindIndexed(field: string): boolean {
		if (this._explicitTokenFieldSelection) {
			return Boolean(this._blindIndexFields?.has(field))
		}
		if (this._baseFields.size > 0) {
			return this._baseFields.has(field)
		}
		return this._indexedFields.size === 0
	}

	isFieldTrigramIndexed(field: string): boolean {
		if (this._explicitTokenFieldSelection) {
			return Boolean(this._trigramFields?.has(field))
		}
		if (this._baseFields.size > 0) {
			return this._baseFields.has(field)
		}
		return this._indexedFields.size === 0
	}

	setDecryptedRowResolver(resolver?: (row: TDataRow) => unknown): void {
		this._decryptedRowResolver = resolver
	}

	hasDecryptedRowResolver(): boolean {
		return typeof this._decryptedRowResolver === 'function'
	}

	private _addBucketRow(field: string, bucket: string, row: TDataRow): void {
		const existingSet = this._fieldBuckets.get(field)
		const isNewBucket = !existingSet || !existingSet.has(bucket)

		if (isNewBucket) {
			const bucketConfig = (this.options.rangeBuckets || this.options.shadowBuckets)?.[field]
			if (bucketConfig && bucketConfig.type === 'stepped') {
				const { allowNarrow, effectiveMaxBucketCount } = resolveSteppedBucketCapParams(bucketConfig, field, {
					allowSensitiveBucket: this.options?.allowSensitiveBucket,
					policy: this.options?.rangeBucketPolicy
				})
				const nextDistinctCount = (existingSet?.size ?? 0) + 1
				const parsed = getSteppedBucketRange(bucket, bucketConfig.step)
				const cfgLower =
					typeof bucketConfig.min === 'number' && Number.isFinite(bucketConfig.min)
						? bucketConfig.min
						: (typeof bucketConfig.floor === 'number' && Number.isFinite(bucketConfig.floor) ? bucketConfig.floor : undefined)
				const cfgUpper =
					typeof bucketConfig.max === 'number' && Number.isFinite(bucketConfig.max)
						? bucketConfig.max
						: (typeof bucketConfig.ceiling === 'number' && Number.isFinite(bucketConfig.ceiling) ? bucketConfig.ceiling : undefined)

				const prevObs = this._steppedObservedBounds.get(field)
				let nextMinLower = prevObs?.minLower ?? cfgLower
				let nextMaxLower = prevObs?.maxLower ?? cfgUpper

				if (parsed !== null) {
					nextMinLower = nextMinLower === undefined ? parsed.min : Math.min(nextMinLower, parsed.min)
					nextMaxLower = nextMaxLower === undefined ? parsed.min : Math.max(nextMaxLower, parsed.min)
				}

				let observedSpanBuckets = nextDistinctCount
				if (nextMinLower !== undefined && nextMaxLower !== undefined && nextMaxLower >= nextMinLower && bucketConfig.step > 0) {
					observedSpanBuckets = Math.floor((nextMaxLower - nextMinLower) / bucketConfig.step) + 1
				}

				const effectiveObservedCount = Math.max(nextDistinctCount, observedSpanBuckets)
				if (effectiveObservedCount > effectiveMaxBucketCount) {
					const minRecommendedStep =
						nextMinLower !== undefined && nextMaxLower !== undefined && nextMaxLower > nextMinLower
							? Math.ceil((nextMaxLower - nextMinLower) / effectiveMaxBucketCount)
							: undefined
					if (!allowNarrow) {
						const domainDetail =
							nextMinLower !== undefined && nextMaxLower !== undefined && nextMaxLower > nextMinLower
								? ` across observed domain [${nextMinLower}, ${nextMaxLower}]`
								: ''
						const stepHint =
							minRecommendedStep !== undefined
								? ` Increase step to >= ${minRecommendedStep}, configure explicit domain bounds, or pass allowNarrowStep: true.`
								: ' Increase step, configure explicit domain bounds, or pass allowNarrowStep: true.'
						throw new Error(
							`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${bucketConfig.step} on field "${field}" produced ${effectiveObservedCount} buckets${domainDetail} (exceeds safe maximum ${effectiveMaxBucketCount}).${stepHint}`
						)
					}
					if (!prevObs?.warned) {
						console.warn(
							`[EncryptionProvider] High-density observed stepped buckets (${bucketConfig.step} -> ${effectiveObservedCount} buckets > ${effectiveMaxBucketCount}) on field "${field}" enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
						)
					}
					this._steppedObservedBounds.set(field, {
						minLower: nextMinLower,
						maxLower: nextMaxLower,
						warned: true
					})
				} else {
					this._steppedObservedBounds.set(field, {
						minLower: nextMinLower,
						maxLower: nextMaxLower,
						warned: prevObs?.warned ?? false
					})
				}
			}
		}

		if (!this._fieldBuckets.has(field)) {
			this._fieldBuckets.set(field, new Set())
		}
		this._fieldBuckets.get(field)!.add(bucket)

		if (!this._bucketToRows.has(field)) {
			this._bucketToRows.set(field, new Map())
		}
		const bucketMap = this._bucketToRows.get(field)!
		if (!bucketMap.has(bucket)) {
			bucketMap.set(bucket, new Set())
		}
		bucketMap.get(bucket)!.add(row)
	}

	getBucketsForField(field: string): Set<string> {
		return this._fieldBuckets.get(field) ?? new Set()
	}

	/**
	 * Evaluates index-time k-anonymity (minimum bucket occupancy) across all populated
	 * shadow buckets using `options.rangeBucketPolicy`.
	 * Warns or throws `ERR_BUCKET_OCCUPANCY_TOO_LOW` according to `minBucketOccupancyAction`.
	 */
	validateBucketOccupancy(): IBucketOccupancyCheckResult {
		return evaluateBucketOccupancy(this._bucketToRows, this.options?.rangeBucketPolicy)
	}

	setRangeBuckets(rangeBuckets?: Record<string, TRangeBucketConfig>): void {
		this.options.rangeBuckets = rangeBuckets
		this._steppedObservedBounds.clear()
		if (rangeBuckets) {
			for (const [f, cfg] of Object.entries(rangeBuckets)) {
				validateRangeBucketConfig(cfg, f, {
					allowSensitiveBucket: this.options?.allowSensitiveBucket,
					policy: this.options?.rangeBucketPolicy
				})
				this._indexedFields.add(f)
				if (cfg.type === 'stepped') {
					const existingBuckets = this._fieldBuckets.get(f)
					if (existingBuckets && existingBuckets.size > 0) {
						validateObservedSteppedBuckets(cfg, existingBuckets, f, {
							allowSensitiveBucket: this.options?.allowSensitiveBucket,
							policy: this.options?.rangeBucketPolicy
						})
					}
				}
			}
		}
	}

	computeRangeBucket(
		val: unknown,
		fieldOrConfig: string | TRangeBucketConfig,
		fieldName?: string,
		options?: IRangeBucketValidationOptions
	): string | undefined {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || this.options.shadowBuckets?.[fieldOrConfig]
			if (!config) return undefined
			return computeRangeBucketUnchecked(val, config)
		}
		if (!fieldOrConfig) return undefined
		return computeRangeBucket(val, fieldOrConfig, fieldName, {
			allowSensitiveBucket: this.options?.allowSensitiveBucket,
			policy: this.options?.rangeBucketPolicy,
			...options
		})
	}

	resolveBucketsForRange(
		operator: string,
		targetValue: unknown,
		fieldOrConfig: string | TRangeBucketConfig,
		knownBuckets?: Iterable<string>,
		fieldName?: string,
		options?: IRangeBucketValidationOptions
	): Set<string> {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || this.options.shadowBuckets?.[fieldOrConfig]
			if (!config) return new Set()
			if (knownBuckets !== undefined && config.type === 'stepped') {
				validateObservedSteppedBuckets(config, knownBuckets, fieldOrConfig, {
					allowSensitiveBucket: this.options?.allowSensitiveBucket,
					policy: this.options?.rangeBucketPolicy,
					...options
				})
			}
			const known = knownBuckets ?? this.getBucketsForField(fieldOrConfig)
			return resolveBucketsForRangeUnchecked(operator, targetValue, config, known)
		}
		if (!fieldOrConfig) return new Set()
		return resolveBucketsForRange(operator, targetValue, fieldOrConfig, knownBuckets, fieldName, {
			allowSensitiveBucket: this.options?.allowSensitiveBucket,
			policy: this.options?.rangeBucketPolicy,
			...options
		})
	}

	getCandidateRowsForBuckets(field: string, bucketKeys: Iterable<string>): Set<TDataRow> {
		const result = new Set<TDataRow>()
		const bucketMap = this._bucketToRows.get(field)
		if (!bucketMap) return result
		for (const b of bucketKeys) {
			const rows = bucketMap.get(b)
			if (rows) {
				for (const r of rows) result.add(r)
			}
		}
		return result
	}

	getCandidateRecordIdsForBuckets(field: string, bucketKeys: Iterable<string>, idKey: string = 'id'): Set<unknown> {
		const result = new Set<unknown>()
		const rows = this.getCandidateRowsForBuckets(field, bucketKeys)
		for (const r of rows) {
			const id = r?.[idKey] ?? r?.id
			if (id !== undefined && id !== null) {
				result.add(id)
			}
		}
		return result
	}

	getCandidateRecordIdsForRange(operator: string, targetValue: unknown, field: string, idKey: string = 'id'): Set<unknown> {
		const buckets = this.resolveBucketsForRange(operator, targetValue, field)
		return this.getCandidateRecordIdsForBuckets(field, buckets, idKey)
	}

	private async _getHmacKey(): Promise<CryptoKey> {
		if (this._hmacKey) return this._hmacKey
		if (!this._rawKeyMaterial) {
			throw new Error('[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY: CSearchIndex HMAC key has been cleared.')
		}
		this._hmacKey = await CKeyManager.deriveBlindIndexHmacKey(this._rawKeyMaterial, {
			kdfIterations: this.options?.kdfIterations,
			maxAllowedIterations: this.options?.maxAllowedIterations
		})
		return this._hmacKey
	}

	/** Clears cached and raw blind-index HMAC key material from this search index and CKeyManager's cache. */
	clearKeys(): void {
		this._hmacKey = undefined
		this._rawKeyMaterial = undefined
		this._keyEpoch++
		this._trigramTokenCache.clear()
		this._termTokenCache.clear()
		this._inflightTokenCache.clear()
		CKeyManager.clearBlindIndexKeyCache()
	}

	/** Purges key material and all in-memory index structures on session logout or provider disposal. */
	dispose(): void {
		this.clearKeys()
		this._index = new WeakMap()
		this._tokenToId.clear()
		this._idToToken = ['']
		this._fieldBuckets.clear()
		this._bucketToRows.clear()
		this._steppedObservedBounds.clear()
		this._decryptedRowResolver = undefined
	}

	[Symbol.dispose](): void {
		this.dispose()
	}

	private _internToken(token: string): number {
		if (!token) return 0
		let id = this._tokenToId.get(token)
		if (id === undefined) {
			id = this._idToToken.length
			this._idToToken.push(token)
			this._tokenToId.set(token, id)
		}
		return id
	}

	private _internTrigramIds(tokens: readonly string[]): Uint32Array | undefined {
		if (tokens.length === 0) return undefined
		const raw = new Uint32Array(tokens.length)
		let count = 0
		for (let i = 0; i < tokens.length; i++) {
			const tok = tokens[i]
			if (tok) {
				raw[count++] = this._internToken(tok)
			}
		}
		if (count === 0) return undefined
		const slice = count === raw.length ? raw : raw.subarray(0, count)
		slice.sort()
		let write = 1
		for (let i = 1; i < count; i++) {
			if (slice[i] !== slice[write - 1]) {
				slice[write++] = slice[i]
			}
		}
		if (write === count && count === raw.length) {
			return raw
		}
		return slice.slice(0, write)
	}

	private _buildTokenCacheKey(input: string, opts: IBlindIndexOptions): string | null {
		if (this._maxTokenCacheSize <= 0) return null
		if (typeof opts.normalizer === 'function' && opts.normalizer !== this.options.normalizer) {
			return null
		}
		const type = opts.type ?? 'eq'
		const field = opts.field ?? ''
		const kid = opts.kid ?? ''
		const locale = opts.locale ?? ''
		const asciiFold = opts.asciiFold ? '1' : '0'
		const version = opts.version ?? ''
		const versionTag = opts.versionTag === true ? '1' : (typeof opts.versionTag === 'string' ? opts.versionTag : '')
		const framing = (opts as { framing?: unknown }).framing ?? ''
		if (!kid && !locale && asciiFold === '0' && version === '' && !versionTag && !framing) {
			return `${type}\0${field}\0${input}`
		}
		return `${type}\0${field}\0${kid}\0${locale}\0${asciiFold}\0${version}\0${versionTag}\0${String(framing)}\0${input}`
	}

	private _computeBlindIndexMemoized(
		input: string,
		key: CryptoKey,
		opts: IBlindIndexOptions,
		cache: Map<string, string>
	): Promise<string> | string {
		const cacheKey = this._buildTokenCacheKey(input, opts)
		if (cacheKey !== null) {
			const cached = getLruCacheEntry(cache, cacheKey)
			if (cached !== undefined) {
				return cached
			}
			const inflight = this._inflightTokenCache.get(cacheKey)
			if (inflight) {
				return inflight
			}
		}

		const epoch = this._keyEpoch
		const promise = CKeyManager.computeBlindIndex(input, key, opts).then(
			(tok) => {
				if (cacheKey !== null) {
					if (this._inflightTokenCache.get(cacheKey) === promise) {
						this._inflightTokenCache.delete(cacheKey)
					}
					if (this._keyEpoch === epoch) {
						setLruCacheEntry(cache, cacheKey, tok, this._maxTokenCacheSize)
					}
				}
				return tok
			},
			(err) => {
				if (cacheKey !== null && this._inflightTokenCache.get(cacheKey) === promise) {
					this._inflightTokenCache.delete(cacheKey)
				}
				throw err
			}
		)

		if (cacheKey !== null) {
			this._inflightTokenCache.set(cacheKey, promise)
		}
		return promise
	}

	/**
	 * Computes a deterministic HMAC-SHA256 token for a term.
	 * Supports domain separation via field name or full IBlindIndexOptions.
	 */
	async computeToken(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
		const normalized = normalizeIndexTerm(term, this.options)
		if (!normalized) return ''
		const key = this._hmacKey ?? await this._getHmacKey()
		const opts: IBlindIndexOptions = typeof fieldOrOptions === 'string'
			? { ...this.options, field: fieldOrOptions, type: 'eq' }
			: (fieldOrOptions ? { ...this.options, ...fieldOrOptions } : this.options)
		return await this._computeBlindIndexMemoized(normalized, key, opts, this._termTokenCache)
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for a term using the configured HMAC key.
	 * Performs Unicode NFKC normalization, trimming, and lowercasing.
	 */
	async computeBlindIndex(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
		return this.computeToken(term, fieldOrOptions)
	}

	private async _computeTrigramTokenList(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<string[]> {
		const trigrams = extractTrigrams(term, this.options)
		const key = this._hmacKey ?? await this._getHmacKey()
		if (trigrams.length === 0) return []
		const opts: IBlindIndexOptions = typeof fieldOrOptions === 'string'
			? { ...this.options, field: fieldOrOptions, type: 'tri' }
			: { ...this.options, type: 'tri', ...fieldOrOptions }

		const results: string[] = new Array(trigrams.length)
		let pendingIndices: number[] | undefined
		let pendingPromises: Promise<string>[] | undefined

		for (let i = 0; i < trigrams.length; i++) {
			const res = this._computeBlindIndexMemoized(trigrams[i], key, opts, this._trigramTokenCache)
			if (typeof res === 'string') {
				results[i] = res
			} else {
				if (!pendingIndices) {
					pendingIndices = []
					pendingPromises = []
				}
				pendingIndices.push(i)
				pendingPromises!.push(res)
			}
		}

		if (pendingPromises && pendingIndices) {
			const resolved = await Promise.all(pendingPromises)
			for (let j = 0; j < pendingIndices.length; j++) {
				results[pendingIndices[j]] = resolved[j]
			}
		}

		return results
	}

	/**
	 * Computes HMAC-SHA256 tokens for all trigrams of a term.
	 * Supports domain separation via field name or full IBlindIndexOptions.
	 */
	async computeTrigramTokens(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<Set<string>> {
		const tokenList = await this._computeTrigramTokenList(term, fieldOrOptions)
		const tokens = new Set<string>()
		for (let i = 0; i < tokenList.length; i++) {
			const tok = tokenList[i]
			if (tok) tokens.add(tok)
		}
		return tokens
	}

	private _getExpectedSchemeId(legacyUnscoped = false): string {
		return computeBlindIndexSchemeId({
			locale: this.options.locale,
			asciiFold: this.options.asciiFold,
			normalizer: this.options.normalizer,
			normalizerId: this.options.normalizerId,
			legacyUnscopedTokens: legacyUnscoped
		})
	}

	private _getAllowedSchemes(): string[] {
		const schemes = [this._getExpectedSchemeId(false)]
		if (this.options.allowLegacyUnscopedTokens) {
			schemes.push(this._getExpectedSchemeId(true))
		}
		return schemes
	}

	private _getExpectedTagPrefix(): string | undefined {
		if (!this.options.versionTag) return undefined
		return typeof this.options.versionTag === 'string'
			? this.options.versionTag
			: (this.options.version !== undefined && this.options.version !== '' ? String(this.options.version) : 'v1')
	}

	private _validatePrecomputedScheme(
		field: string,
		tokens: readonly string[],
		persistedScheme: unknown,
		schemeColumn: string
	): Error | undefined {
		try {
			validateStoredBlindIndexTokenMetadata({
				tokens,
				persistedScheme,
				expectedSchemeId: this._getExpectedSchemeId(false),
				allowedSchemes: this._getAllowedSchemes(),
				expectedTag: this._getExpectedTagPrefix(),
				allowUntaggedLegacyTokens: this.options.allowUntaggedLegacyTokens === true,
				field,
				schemeColumn,
				caller: 'CSearchIndex'
			})
			return undefined
		} catch (err) {
			return err instanceof Error ? err : new Error(String(err))
		}
	}

	/**
	 * Indexes a single row before its fields are encrypted.
	 */
	async indexRow(row: unknown, plaintextFields?: Record<string, unknown>): Promise<void> {
		if (!row || typeof row !== 'object') return
		const rowObj = row as TDataRow

		let fieldMap = this._index.get(rowObj)
		if (!fieldMap) {
			fieldMap = Object.create(null) as Record<string, ISearchIndexCompactEntry>
			this._index.set(rowObj, fieldMap)
		}

		const fieldsToProcess: Iterable<string> = this._indexedFields.size > 0
			? this._indexedFields
			: Object.keys(plaintextFields || rowObj)
		const rangeBuckets = this.options.rangeBuckets || this.options.shadowBuckets

		for (const field of fieldsToProcess) {
			const rawVal = plaintextFields && plaintextFields[field] !== undefined
				? plaintextFields[field]
				: rowObj[field]

			const bucketConfig = rangeBuckets?.[field]
			const shouldBlindIndex = this.isFieldBlindIndexed(field)
			const shouldTrigrams = this.isFieldTrigramIndexed(field)

			if (rawVal !== undefined && rawVal !== null && !this._isEncryptedEnvelope(rawVal)) {
				let tokenId = 0
				let trigramIds: Uint32Array | undefined
				if (shouldBlindIndex || shouldTrigrams) {
					try {
						if (shouldBlindIndex && shouldTrigrams) {
							const [tok, triList] = await Promise.all([
								this.computeToken(rawVal, field),
								this._computeTrigramTokenList(rawVal, field)
							])
							tokenId = tok ? this._internToken(tok) : 0
							trigramIds = this._internTrigramIds(triList)
						} else if (shouldBlindIndex) {
							const tok = await this.computeToken(rawVal, field)
							tokenId = tok ? this._internToken(tok) : 0
						} else if (shouldTrigrams) {
							const triList = await this._computeTrigramTokenList(rawVal, field)
							trigramIds = this._internTrigramIds(triList)
						}
					} catch {
						// Fallback when only rangeBuckets is active or rawKeyMaterial is a placeholder
					}
				}

				let bucket: string | undefined
				if (bucketConfig) {
					bucket = computeRangeBucketUnchecked(rawVal, bucketConfig)
					if (bucket !== undefined) {
						this._addBucketRow(field, bucket, rowObj)
					}
				}

				if (shouldBlindIndex || shouldTrigrams || bucket !== undefined) {
					fieldMap[field] = { tokenId, trigramIds, bucket }
				}
			} else if (this._isEncryptedEnvelope(rawVal)) {
				const bidxCol = Object.prototype.hasOwnProperty.call(rowObj, `${field}_bidx`) ? `${field}_bidx` : `${field}_token`
				const triCol = Object.prototype.hasOwnProperty.call(rowObj, `${field}_trigrams`) ? `${field}_trigrams` : `${field}_tri`
				const precomputedToken = shouldBlindIndex ? rowObj[bidxCol] : undefined
				const precomputedTri = shouldTrigrams ? rowObj[triCol] : undefined
				const precomputedBucket = rowObj[`${field}_bucket`] ?? rowObj[`${field}_bkt`]

				const validTrigrams: string[] = []
				if (Array.isArray(precomputedTri)) {
					for (const t of precomputedTri) {
						if (typeof t === 'string' && /^(?:[A-Za-z0-9._-]+:)?[a-f0-9]{64}$/.test(t)) {
							validTrigrams.push(t)
						}
					}
				}
				const trigramIds = this._internTrigramIds(validTrigrams)

				let tokenId = 0
				let bidxSchemeError: Error | undefined
				if (typeof precomputedToken === 'string' && precomputedToken) {
					if (/^(?:[A-Za-z0-9._-]+:)?[a-f0-9]{64}$/.test(precomputedToken)) {
						tokenId = this._internToken(precomputedToken)
						const bidxSchemeCol = `${bidxCol}_scheme`
						const persistedBidxScheme = Object.prototype.hasOwnProperty.call(rowObj, bidxSchemeCol)
							? rowObj[bidxSchemeCol]
							: rowObj[`${field}_bidx_scheme`]
						bidxSchemeError = this._validatePrecomputedScheme(
							field,
							[precomputedToken],
							persistedBidxScheme,
							bidxSchemeCol
						)
					} else {
						console.warn(`[Katlux Providers] CSearchIndex: Ingested precomputed token for field "${field}" does not match valid 64-character lowercase hex format. Skipping.`)
					}
				}

				let trigramSchemeError: Error | undefined
				if (validTrigrams.length > 0) {
					const triSchemeCol = `${triCol}_scheme`
					const persistedTriScheme = Object.prototype.hasOwnProperty.call(rowObj, triSchemeCol)
						? rowObj[triSchemeCol]
						: rowObj[`${field}_trigrams_scheme`]
					trigramSchemeError = this._validatePrecomputedScheme(
						field,
						validTrigrams,
						persistedTriScheme,
						triSchemeCol
					)
				}

				let bucket: string | undefined
				if (precomputedBucket !== undefined && precomputedBucket !== null) {
					bucket = String(precomputedBucket)
					this._addBucketRow(field, bucket, rowObj)
				}

				if (
					tokenId > 0 ||
					(trigramIds && trigramIds.length > 0) ||
					bucket !== undefined ||
					bidxSchemeError !== undefined ||
					trigramSchemeError !== undefined
				) {
					fieldMap[field] = {
						tokenId,
						trigramIds,
						bucket,
						...(bidxSchemeError ? { bidxSchemeError } : {}),
						...(trigramSchemeError ? { trigramSchemeError } : {})
					}
				}
			}
		}
	}

	/**
	 * Indexes a row using pre-decrypted plaintext field values.
	 * Allows indexing rows that contain pre-encrypted ciphertext envelopes in allData.
	 */
	async indexRowDecrypted(row: unknown, decryptedPlaintext: Record<string, unknown>): Promise<void> {
		return this.indexRow(row, decryptedPlaintext)
	}

	/**
	 * Indexes an array of rows in bounded concurrent chunks with event-loop yields.
	 */
	async indexRows<TRow = TDataRow>(
		rows: TRow[],
		plaintextMap?: Map<TRow, Record<string, unknown>>,
		options?: { chunkSize?: number; yieldStrategy?: 'microtask' | 'timeout' }
	): Promise<void> {
		if (!rows || rows.length === 0) return
		const chunkSize = options?.chunkSize && options.chunkSize > 0
			? Math.floor(options.chunkSize)
			: DEFAULT_SEARCH_INDEX_CHUNK_SIZE
		const yieldFn = options?.yieldStrategy === 'microtask'
			? () => new Promise<void>(resolve => queueMicrotask(resolve))
			: () => new Promise<void>(resolve => setTimeout(resolve, 0))

		for (let offset = 0; offset < rows.length; offset += chunkSize) {
			const end = Math.min(offset + chunkSize, rows.length)
			const batch: Promise<void>[] = new Array(end - offset)
			for (let i = offset; i < end; i++) {
				const row = rows[i]
				const plain = plaintextMap?.get(row)
				batch[i - offset] = this.indexRow(row, plain)
			}
			const results = await Promise.allSettled(batch)
			for (const res of results) {
				if (res.status === 'rejected') {
					const reason = res.reason
					if (
						reason instanceof Error &&
						(reason.message.includes('ERR_BUCKET_STEP_TOO_NARROW') || reason.message.includes('ERR_BUCKET_OCCUPANCY_TOO_LOW'))
					) {
						throw reason
					}
					console.warn('[Katlux Providers] CSearchIndex failed to index row:', reason)
				}
			}
			if (end < rows.length) {
				await yieldFn()
			}
		}
		this.validateBucketOccupancy()
	}

	private _getCompactEntry(row: unknown, field: string): ISearchIndexCompactEntry | undefined {
		if (!row || typeof row !== 'object') return undefined
		const rowObj = row as TDataRow
		const directMap = this._index.get(rowObj)
		if (directMap && Object.hasOwn(directMap, field)) {
			return directMap[field]
		}
		if (rowObj.data && typeof rowObj.data === 'object') {
			const dataMap = this._index.get(rowObj.data)
			if (dataMap && Object.hasOwn(dataMap, field)) {
				return dataMap[field]
			}
		}
		return undefined
	}

	/**
	 * Returns the index entry for a given row and field.
	 */
	getEntry(row: unknown, field: string): ISearchIndexRowEntry | undefined {
		const compact = this._getCompactEntry(row, field)
		if (!compact) return undefined
		const token = compact.tokenId > 0 ? (this._idToToken[compact.tokenId] ?? '') : ''
		const trigrams = new Set<string>()
		if (compact.trigramIds) {
			for (let i = 0; i < compact.trigramIds.length; i++) {
				const tok = this._idToToken[compact.trigramIds[i]]
				if (tok) trigrams.add(tok)
			}
		}
		return {
			token,
			trigrams,
			bucket: compact.bucket
		}
	}

	/**
	 * Evaluates whether a row matches an exact or substring query on an indexed encrypted field.
	 */
	async evaluateField(operator: string, row: unknown, field: string, filterValue: unknown): Promise<boolean | null> {
		return evaluateSearchField(this._createEvalContext(), operator, row as TDataRow, field, filterValue)
	}

	private _isEncryptedEnvelope(val: unknown): boolean {
		return typeof val === 'object' && val !== null && (val as { __encrypted?: unknown }).__encrypted === true
	}

	private _getRowFieldValue(row: unknown, key: string): unknown {
		if (!row || typeof row !== 'object') return undefined
		const rowObj = row as TDataRow
		if (this._decryptedRowResolver) {
			const dec = this._decryptedRowResolver(rowObj)
			if (dec && typeof dec === 'object') {
				const decRec = dec as Record<string, unknown>
				if (decRec[key] !== undefined && !this._isEncryptedEnvelope(decRec[key])) {
					return decRec[key]
				}
			}
		}
		if (rowObj[key] !== undefined) {
			const val = rowObj[key]
			if (this._isEncryptedEnvelope(val)) {
				return undefined
			}
			return val
		}
		if (rowObj.data && typeof rowObj.data === 'object') {
			const dataRec = rowObj.data as TDataRow
			if (dataRec[key] !== undefined) {
				const val = dataRec[key]
				if (this._isEncryptedEnvelope(val)) {
					if (this._decryptedRowResolver) {
						const dec = this._decryptedRowResolver(dataRec)
						if (dec && typeof dec === 'object') {
							const decRec = dec as Record<string, unknown>
							if (decRec[key] !== undefined && !this._isEncryptedEnvelope(decRec[key])) {
								return decRec[key]
							}
						}
					}
					return undefined
				}
				return val
			}
		}
		if (key in rowObj) return rowObj[key]
		if (rowObj.data && typeof rowObj.data === 'object' && key in rowObj.data) {
			return (rowObj.data as TDataRow)[key]
		}
		return undefined
	}

	private _createEvalContext(): ISearchIndexEvalContext {
		return {
			options: this.options,
			minSearchLength: this.minSearchLength,
			indexedFields: this._indexedFields,
			getEntry: (row, field) => this.getEntry(row, field),
			getCompactEntry: (row, field) => this._getCompactEntry(row, field),
			getTokenId: (token) => this._tokenToId.get(token) ?? 0,
			getRowFieldValue: (row, key) => this._getRowFieldValue(row, key),
			isFieldBlindIndexed: (field) => this.isFieldBlindIndexed(field),
			isFieldTrigramIndexed: (field) => this.isFieldTrigramIndexed(field),
			computeToken: (term, fieldOrOpts) => this.computeToken(term, fieldOrOpts),
			computeTrigramTokens: (term, fieldOrOpts) => this.computeTrigramTokens(term, fieldOrOpts),
			resolveBucketsForRange: (op, val, fieldOrCfg, known, fieldName) => this.resolveBucketsForRange(op, val, fieldOrCfg, known, fieldName),
			getBucketsForField: (field) => this.getBucketsForField(field)
		}
	}

	/**
	 * Pre-computes query tokens for an active filter, returning a high-performance synchronous
	 * evaluator function suitable for row-by-row filtering in memory.
	 *
	 * Supports hybrid evaluation across encrypted blind-indexed fields and unindexed / plaintext fields:
	 * - Evaluates candidate rows matching the encrypted blind index first.
	 * - Evaluates all unindexed filter conditions against decrypted/plaintext row fields in memory.
	 * - Never treats an unhandled filter branch or null evaluator as a match-all inside an AND conjunction.
	 */
	async createFilterEvaluator(filter: IDataFilter | unknown): Promise<((row: unknown) => boolean) | null> {
		if (!filter || typeof filter !== 'object' || (filter as { active?: unknown }).active === false) return null

		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return null

		return compileSearchFilterEvaluator(this._createEvalContext(), norm)
	}

	/**
	 * Secondary in-memory verification filter executed post-decryption to filter out
	 * false positives from non-contiguous trigram matches and verify exact substring containment.
	 */
	verifyDecryptedRows<T = TDataRow>(rows: T[], filter: IDataFilter | unknown): T[] {
		if (!filter || typeof filter !== 'object' || (filter as { active?: unknown }).active === false || !Array.isArray(rows) || rows.length === 0) {
			return rows
		}
		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return rows

		return rows.filter(row => {
			const rowRec = row as Record<string, unknown> | null | undefined
			const evalTarget = (rowRec && typeof rowRec === 'object' && rowRec.data && typeof rowRec.data === 'object')
				? { ...(rowRec.data as Record<string, unknown>), ...rowRec }
				: row
			return evaluateFilter(norm, evalTarget, this.options)
		})
	}

	/**
	 * Verifies a single decrypted row against an active filter post-decryption.
	 */
	verifyDecryptedRow(row: unknown, filter: IDataFilter | unknown): boolean {
		if (!filter || typeof filter !== 'object' || (filter as { active?: unknown }).active === false) return true
		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return true
		const rowRec = row as Record<string, unknown> | null | undefined
		const evalTarget = (rowRec && typeof rowRec === 'object' && rowRec.data && typeof rowRec.data === 'object')
			? { ...(rowRec.data as Record<string, unknown>), ...rowRec }
			: row
		return evaluateFilter(norm, evalTarget, this.options)
	}

	/**
	 * Determines whether an active filter requires post-decryption verification
	 * (e.g. for substring / trigram queries, short queries < minSearchLength, range buckets,
	 * or any queries that may yield candidate false positives in stage-1 blind index filtering).
	 */
	requiresPostVerification(filter: IDataFilter | unknown): boolean {
		return filterRequiresPostVerification(
			filter,
			this.options,
			this._indexedFields,
			this.minSearchLength,
			(field) => this.isFieldBlindIndexed(field)
		)
	}
}
