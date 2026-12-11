import type {
	IDataFilter,
	TDataRow,
	TKeyProvider,
	ISearchIndexOptions,
	ISearchIndexRowEntry,
	ISearchIndexEvalContext
} from '../types'
import type { IBlindIndexOptions, TRangeBucketConfig } from './types'
import { CKeyManager } from './CKeyManager'
import { normalizeFilter, evaluateFilter } from '../utils/filterLogic'
import {
	computeRangeBucket,
	computeRangeBucketUnchecked,
	resolveBucketsForRange,
	resolveBucketsForRangeUnchecked,
	validateRangeBucketConfig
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
	type ISearchIndexEvalContext
} from './searchIndex/searchIndexTypes'

/**
 * CSearchIndex provides deterministic blind indexing (HMAC-SHA256) and trigram token sets
 * for client-side privacy-preserving searching and filtering across encrypted fields without decryption.
 */
export class CSearchIndex {
	private _hmacKey?: CryptoKey
	private _rawKeyMaterial?: TKeyProvider
	private _index = new WeakMap<object, Map<string, ISearchIndexRowEntry>>()
	private _indexedFields: Set<string>
	private _baseFields: Set<string>
	private _blindIndexFields?: Set<string>
	private _trigramFields?: Set<string>
	private _explicitTokenFieldSelection: boolean = false
	private _fieldBuckets = new Map<string, Set<string>>()
	private _bucketToRows = new Map<string, Map<string, Set<TDataRow>>>()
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

	setRangeBuckets(rangeBuckets?: Record<string, TRangeBucketConfig>): void {
		this.options.rangeBuckets = rangeBuckets
		if (rangeBuckets) {
			for (const [f, cfg] of Object.entries(rangeBuckets)) {
				validateRangeBucketConfig(cfg, f, {
					allowSensitiveBucket: this.options?.allowSensitiveBucket,
					policy: this.options?.rangeBucketPolicy
				})
				this._indexedFields.add(f)
			}
		}
	}

	computeRangeBucket(
		val: unknown,
		fieldOrConfig: string | TRangeBucketConfig,
		fieldName?: string,
		options?: { allowSensitiveBucket?: boolean }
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
		options?: { allowSensitiveBucket?: boolean }
	): Set<string> {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || this.options.shadowBuckets?.[fieldOrConfig]
			if (!config) return new Set()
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
		CKeyManager.clearBlindIndexKeyCache()
	}

	/** Purges key material and all in-memory index structures on session logout or provider disposal. */
	dispose(): void {
		this.clearKeys()
		this._index = new WeakMap()
		this._fieldBuckets.clear()
		this._bucketToRows.clear()
		this._decryptedRowResolver = undefined
	}

	[Symbol.dispose](): void {
		this.dispose()
	}

	/**
	 * Computes a deterministic HMAC-SHA256 token for a term.
	 * Supports domain separation via field name or full IBlindIndexOptions.
	 */
	async computeToken(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
		const normalized = normalizeIndexTerm(term, this.options)
		if (!normalized) return ''
		const key = await this._getHmacKey()
		const opts: IBlindIndexOptions | undefined = typeof fieldOrOptions === 'string'
			? { ...this.options, field: fieldOrOptions, type: 'eq' }
			: (fieldOrOptions ? { ...this.options, ...fieldOrOptions } : this.options)
		return CKeyManager.computeBlindIndex(normalized, key, opts)
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for a term using the configured HMAC key.
	 * Performs Unicode NFKC normalization, trimming, and lowercasing.
	 */
	async computeBlindIndex(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
		return this.computeToken(term, fieldOrOptions)
	}

	/**
	 * Computes HMAC-SHA256 tokens for all trigrams of a term.
	 * Supports domain separation via field name or full IBlindIndexOptions.
	 */
	async computeTrigramTokens(term: unknown, fieldOrOptions?: string | IBlindIndexOptions): Promise<Set<string>> {
		const trigrams = extractTrigrams(term, this.options)
		const key = await this._getHmacKey()
		const opts: IBlindIndexOptions = typeof fieldOrOptions === 'string'
			? { ...this.options, field: fieldOrOptions, type: 'tri' }
			: { ...this.options, type: 'tri', ...fieldOrOptions }
		const tokenList = await Promise.all(trigrams.map(tri => CKeyManager.computeBlindIndex(tri, key, opts)))
		const tokens = new Set<string>()
		for (const tok of tokenList) {
			if (tok) tokens.add(tok)
		}
		return tokens
	}

	/**
	 * Indexes a single row before its fields are encrypted.
	 */
	async indexRow(row: unknown, plaintextFields?: Record<string, unknown>): Promise<void> {
		if (!row || typeof row !== 'object') return
		const rowObj = row as TDataRow

		let fieldMap = this._index.get(rowObj)
		if (!fieldMap) {
			fieldMap = new Map()
			this._index.set(rowObj, fieldMap)
		}

		const fieldsToProcess = this._explicitTokenFieldSelection
			? Array.from(this._indexedFields)
			: (this._indexedFields.size > 0
				? Array.from(this._indexedFields)
				: Object.keys(plaintextFields || rowObj))

		for (const field of fieldsToProcess) {
			const rawVal = plaintextFields && plaintextFields[field] !== undefined
				? plaintextFields[field]
				: rowObj[field]

			const rangeBuckets = this.options.rangeBuckets || this.options.shadowBuckets
			const bucketConfig = rangeBuckets?.[field]
			const shouldBlindIndex = this.isFieldBlindIndexed(field)
			const shouldTrigrams = this.isFieldTrigramIndexed(field)

			if (rawVal !== undefined && rawVal !== null && !this._isEncryptedEnvelope(rawVal)) {
				let token = ''
				let trigrams = new Set<string>()
				if (shouldBlindIndex || shouldTrigrams) {
					try {
						if (shouldBlindIndex) {
							token = await this.computeToken(rawVal, field)
						}
						if (shouldTrigrams) {
							trigrams = await this.computeTrigramTokens(rawVal, field)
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
					fieldMap.set(field, { token, trigrams, bucket })
				}
			} else if (this._isEncryptedEnvelope(rawVal)) {
				const precomputedToken = shouldBlindIndex ? (rowObj[`${field}_bidx`] || rowObj[`${field}_token`]) : undefined
				const precomputedTri = shouldTrigrams ? (rowObj[`${field}_trigrams`] || rowObj[`${field}_tri`]) : undefined
				const precomputedBucket = rowObj[`${field}_bucket`] ?? rowObj[`${field}_bkt`]

				const trigramsSet = new Set<string>()
				if (Array.isArray(precomputedTri)) {
					for (const t of precomputedTri) {
						if (typeof t === 'string' && /^(?:[A-Za-z0-9._-]+:)?[a-f0-9]{64}$/.test(t)) {
							trigramsSet.add(t)
						}
					}
				}

				let validToken = ''
				if (typeof precomputedToken === 'string' && precomputedToken) {
					if (/^(?:[A-Za-z0-9._-]+:)?[a-f0-9]{64}$/.test(precomputedToken)) {
						validToken = precomputedToken
					} else {
						console.warn(`[Katlux Providers] CSearchIndex: Ingested precomputed token for field "${field}" does not match valid 64-character lowercase hex format. Skipping.`)
					}
				}

				let bucket: string | undefined
				if (precomputedBucket !== undefined) {
					bucket = String(precomputedBucket)
					this._addBucketRow(field, bucket, rowObj)
				}

				if (validToken || trigramsSet.size > 0 || bucket !== undefined) {
					fieldMap.set(field, { token: validToken, trigrams: trigramsSet, bucket })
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
	 * Indexes an array of rows.
	 */
	async indexRows<TRow = TDataRow>(rows: TRow[], plaintextMap?: Map<TRow, Record<string, unknown>>): Promise<void> {
		if (!rows || rows.length === 0) return
		const results = await Promise.allSettled(rows.map(row => {
			const plain = plaintextMap?.get(row)
			return this.indexRow(row, plain)
		}))
		for (const res of results) {
			if (res.status === 'rejected') {
				console.warn('[Katlux Providers] CSearchIndex failed to index row:', res.reason)
			}
		}
	}

	/**
	 * Returns the index entry for a given row and field.
	 */
	getEntry(row: unknown, field: string): ISearchIndexRowEntry | undefined {
		if (!row || typeof row !== 'object') return undefined
		const rowObj = row as TDataRow
		const direct = this._index.get(rowObj)?.get(field)
		if (direct) return direct
		if (rowObj.data && typeof rowObj.data === 'object') {
			return this._index.get(rowObj.data)?.get(field)
		}
		return undefined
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
