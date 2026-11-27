import type {
	IDataFilter,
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
	private _index = new WeakMap<any, Map<string, ISearchIndexRowEntry>>()
	private _indexedFields: Set<string>
	private _fieldBuckets = new Map<string, Set<string>>()
	private _bucketToRows = new Map<string, Map<string, Set<any>>>()
	private _decryptedRowResolver?: (row: any) => any
	public minSearchLength: number = 3
	public options: ISearchIndexOptions

	constructor(keyMaterial: TKeyProvider, fields: string[] = [], options?: ISearchIndexOptions) {
		if (!keyMaterial) {
			throw new Error('[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY: CSearchIndex requires a dedicated HMAC key.')
		}
		this._rawKeyMaterial = keyMaterial
		this._indexedFields = new Set(fields)
		this.options = options || {}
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
		this._indexedFields = new Set(fields)
	}

	isFieldIndexed(field: string): boolean {
		return this._indexedFields.size === 0 || this._indexedFields.has(field)
	}

	setDecryptedRowResolver(resolver?: (row: any) => any): void {
		this._decryptedRowResolver = resolver
	}

	hasDecryptedRowResolver(): boolean {
		return typeof this._decryptedRowResolver === 'function'
	}

	private _addBucketRow(field: string, bucket: string, row: any): void {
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
		val: any,
		fieldOrConfig: string | TRangeBucketConfig,
		fieldName?: string,
		options?: { allowSensitiveBucket?: boolean }
	): string | undefined {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || (this.options as any)?.shadowBuckets?.[fieldOrConfig]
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
		targetValue: any,
		fieldOrConfig: string | TRangeBucketConfig,
		knownBuckets?: Iterable<string>,
		fieldName?: string,
		options?: { allowSensitiveBucket?: boolean }
	): Set<string> {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || (this.options as any)?.shadowBuckets?.[fieldOrConfig]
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

	getCandidateRowsForBuckets(field: string, bucketKeys: Iterable<string>): Set<any> {
		const result = new Set<any>()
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

	getCandidateRecordIdsForBuckets(field: string, bucketKeys: Iterable<string>, idKey: string = 'id'): Set<any> {
		const result = new Set<any>()
		const rows = this.getCandidateRowsForBuckets(field, bucketKeys)
		for (const r of rows) {
			const id = r?.[idKey] ?? r?.id
			if (id !== undefined && id !== null) {
				result.add(id)
			}
		}
		return result
	}

	getCandidateRecordIdsForRange(operator: string, targetValue: any, field: string, idKey: string = 'id'): Set<any> {
		const buckets = this.resolveBucketsForRange(operator, targetValue, field)
		return this.getCandidateRecordIdsForBuckets(field, buckets, idKey)
	}

	private async _getHmacKey(): Promise<CryptoKey> {
		if (this._hmacKey) return this._hmacKey
		if (!this._rawKeyMaterial) {
			throw new Error('[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY: CSearchIndex HMAC key has been cleared.')
		}
		this._hmacKey = await CKeyManager.deriveBlindIndexHmacKey(this._rawKeyMaterial, {
			kdfIterations: this.options?.kdfIterations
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
	async computeToken(term: any, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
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
	async computeBlindIndex(term: any, fieldOrOptions?: string | IBlindIndexOptions): Promise<string> {
		return this.computeToken(term, fieldOrOptions)
	}

	/**
	 * Computes HMAC-SHA256 tokens for all trigrams of a term.
	 * Supports domain separation via field name or full IBlindIndexOptions.
	 */
	async computeTrigramTokens(term: any, fieldOrOptions?: string | IBlindIndexOptions): Promise<Set<string>> {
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
	async indexRow(row: any, plaintextFields?: Record<string, any>): Promise<void> {
		if (!row || typeof row !== 'object') return

		let fieldMap = this._index.get(row)
		if (!fieldMap) {
			fieldMap = new Map()
			this._index.set(row, fieldMap)
		}

		const fieldsToProcess = this._indexedFields.size > 0
			? Array.from(this._indexedFields)
			: Object.keys(plaintextFields || row)

		for (const field of fieldsToProcess) {
			const rawVal = plaintextFields && plaintextFields[field] !== undefined
				? plaintextFields[field]
				: row[field]

			const rangeBuckets = this.options.rangeBuckets || (this.options as any).shadowBuckets
			const bucketConfig = rangeBuckets?.[field]

			if (rawVal !== undefined && rawVal !== null && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
				let token = ''
				let trigrams = new Set<string>()
				try {
					token = await this.computeToken(rawVal, field)
					trigrams = await this.computeTrigramTokens(rawVal, field)
				} catch {
					// Fallback when only rangeBuckets is active or rawKeyMaterial is a placeholder
				}

				let bucket: string | undefined
				if (bucketConfig) {
					bucket = computeRangeBucketUnchecked(rawVal, bucketConfig)
					if (bucket !== undefined) {
						this._addBucketRow(field, bucket, row)
					}
				}

				fieldMap.set(field, { token, trigrams, bucket })
			} else if (rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true) {
				const precomputedToken = row[`${field}_bidx`] || row[`${field}_token`]
				const precomputedTri = row[`${field}_trigrams`] || row[`${field}_tri`]
				const precomputedBucket = row[`${field}_bucket`] ?? row[`${field}_bkt`]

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
					this._addBucketRow(field, bucket, row)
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
	async indexRowDecrypted(row: any, decryptedPlaintext: Record<string, any>): Promise<void> {
		return this.indexRow(row, decryptedPlaintext)
	}

	/**
	 * Indexes an array of rows.
	 */
	async indexRows(rows: any[], plaintextMap?: Map<any, Record<string, any>>): Promise<void> {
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
	getEntry(row: any, field: string): ISearchIndexRowEntry | undefined {
		if (!row || typeof row !== 'object') return undefined
		const direct = this._index.get(row)?.get(field)
		if (direct) return direct
		if (row.data && typeof row.data === 'object') {
			return this._index.get(row.data)?.get(field)
		}
		return undefined
	}

	/**
	 * Evaluates whether a row matches an exact or substring query on an indexed encrypted field.
	 */
	async evaluateField(operator: string, row: any, field: string, filterValue: any): Promise<boolean | null> {
		return evaluateSearchField(this._createEvalContext(), operator, row, field, filterValue)
	}

	private _isEncryptedEnvelope(val: unknown): boolean {
		return typeof val === 'object' && val !== null && (val as any).__encrypted === true
	}

	private _getRowFieldValue(row: any, key: string): any {
		if (!row || typeof row !== 'object') return undefined
		if (this._decryptedRowResolver) {
			const dec = this._decryptedRowResolver(row)
			if (dec && dec[key] !== undefined && !this._isEncryptedEnvelope(dec[key])) {
				return dec[key]
			}
		}
		if (row[key] !== undefined) {
			const val = row[key]
			if (this._isEncryptedEnvelope(val)) {
				return undefined
			}
			return val
		}
		if (row.data && typeof row.data === 'object' && row.data[key] !== undefined) {
			const val = row.data[key]
			if (this._isEncryptedEnvelope(val)) {
				if (this._decryptedRowResolver) {
					const dec = this._decryptedRowResolver(row.data)
					if (dec && dec[key] !== undefined && !this._isEncryptedEnvelope(dec[key])) {
						return dec[key]
					}
				}
				return undefined
			}
			return val
		}
		if (key in row) return row[key]
		if (row.data && typeof row.data === 'object' && key in row.data) {
			return row.data[key]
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
	async createFilterEvaluator(filter: IDataFilter | any): Promise<((row: any) => boolean) | null> {
		if (!filter || filter.active === false) return null

		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return null

		return compileSearchFilterEvaluator(this._createEvalContext(), norm)
	}

	/**
	 * Secondary in-memory verification filter executed post-decryption to filter out
	 * false positives from non-contiguous trigram matches and verify exact substring containment.
	 */
	verifyDecryptedRows<T = any>(rows: T[], filter: IDataFilter | any): T[] {
		if (!filter || filter.active === false || !Array.isArray(rows) || rows.length === 0) {
			return rows
		}
		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return rows

		return rows.filter(row => {
			const evalTarget = (row && typeof row === 'object' && (row as any).data && typeof (row as any).data === 'object')
				? { ...(row as any).data, ...row }
				: row
			return evaluateFilter(norm, evalTarget, this.options)
		})
	}

	/**
	 * Verifies a single decrypted row against an active filter post-decryption.
	 */
	verifyDecryptedRow(row: any, filter: IDataFilter | any): boolean {
		if (!filter || filter.active === false) return true
		const norm = normalizeFilter(filter)
		if (!norm || norm.active === false) return true
		const evalTarget = (row && typeof row === 'object' && row.data && typeof row.data === 'object')
			? { ...row.data, ...row }
			: row
		return evaluateFilter(norm, evalTarget, this.options)
	}

	/**
	 * Determines whether an active filter requires post-decryption verification
	 * (e.g. for substring / trigram queries, short queries < minSearchLength, range buckets,
	 * or any queries that may yield candidate false positives in stage-1 blind index filtering).
	 */
	requiresPostVerification(filter: IDataFilter | any): boolean {
		return filterRequiresPostVerification(filter, this.options, this._indexedFields, this.minSearchLength)
	}
}
