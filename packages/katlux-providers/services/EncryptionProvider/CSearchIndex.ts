import type { IDataFilter, TKeyProvider } from '../types'
import type { IBlindIndexOptions, TRangeBucketConfig } from './types'
import { EDataFilterOperator } from '../types'
import { getSubtleCrypto } from './cryptoUtils'
import { CKeyManager } from './CKeyManager'
import { applyOperator, normalizeFilter, evaluateFilter, compareIn, compareContains } from '../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../utils/normalization'
import {
	computeRangeBucket,
	computeRangeBucketUnchecked,
	resolveBucketsForRange,
	resolveBucketsForRangeUnchecked,
	validateRangeBucketConfig
} from './rangeBucketing'

const textEncoder = new TextEncoder()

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

export interface ISearchIndexRowEntry {
	token: string
	trigrams: Set<string>
	bucket?: string
}

function invertFilterOperator(operator: any): any {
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

function negateFilterNode(filter: IDataFilter): IDataFilter {
	if (!filter || typeof filter !== 'object') return filter
	const op = filter.operator

	if (op === EDataFilterOperator.Nor) {
		return {
			...filter,
			operator: EDataFilterOperator.Or
		}
	}
	if (op === EDataFilterOperator.Nand) {
		return {
			...filter,
			operator: EDataFilterOperator.And
		}
	}
	if (op === EDataFilterOperator.And) {
		const children = Array.isArray(filter.field)
			? filter.field.map(sf => negateFilterNode(sf))
			: filter.field
		return {
			...filter,
			operator: EDataFilterOperator.Or,
			field: children
		}
	}
	if (op === EDataFilterOperator.Or) {
		const children = Array.isArray(filter.field)
			? filter.field.map(sf => negateFilterNode(sf))
			: filter.field
		return {
			...filter,
			operator: EDataFilterOperator.And,
			field: children
		}
	}

	return {
		...filter,
		operator: invertFilterOperator(op)
	}
}

/**
 * CSearchIndex provides deterministic blind indexing (HMAC-SHA256) and trigram token sets
 * for client-side privacy-preserving searching and filtering across encrypted fields without decryption.
 */
export class CSearchIndex {
	private _hmacKey?: CryptoKey
	private _rawKeyMaterial: TKeyProvider
	private _index = new WeakMap<any, Map<string, ISearchIndexRowEntry>>()
	private _indexedFields: Set<string>
	private _fieldBuckets = new Map<string, Set<string>>()
	private _bucketToRows = new Map<string, Map<string, Set<any>>>()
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
				validateRangeBucketConfig(cfg, f)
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

	private _decryptedRowResolver?: (row: any) => any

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
				validateRangeBucketConfig(cfg, f)
				this._indexedFields.add(f)
			}
		}
	}

	computeRangeBucket(val: any, fieldOrConfig: string | TRangeBucketConfig): string | undefined {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || (this.options as any)?.shadowBuckets?.[fieldOrConfig]
			if (!config) return undefined
			return computeRangeBucketUnchecked(val, config)
		}
		if (!fieldOrConfig) return undefined
		return computeRangeBucket(val, fieldOrConfig)
	}

	resolveBucketsForRange(
		operator: string,
		targetValue: any,
		fieldOrConfig: string | TRangeBucketConfig,
		knownBuckets?: Iterable<string>
	): Set<string> {
		if (typeof fieldOrConfig === 'string') {
			const config = this.options.rangeBuckets?.[fieldOrConfig] || (this.options as any)?.shadowBuckets?.[fieldOrConfig]
			if (!config) return new Set()
			const known = knownBuckets ?? this.getBucketsForField(fieldOrConfig)
			return resolveBucketsForRangeUnchecked(operator, targetValue, config, known)
		}
		if (!fieldOrConfig) return new Set()
		return resolveBucketsForRange(operator, targetValue, fieldOrConfig, knownBuckets)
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
		this._hmacKey = await CKeyManager.deriveBlindIndexHmacKey(this._rawKeyMaterial)
		return this._hmacKey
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
				// Check for pre-computed blind index token columns on the row (e.g. tin_bidx or tin_token)
				const precomputedToken = row[`${field}_bidx`] || row[`${field}_token`]
				const precomputedTri = row[`${field}_trigrams`] || row[`${field}_tri`]
				const precomputedBucket = row[`${field}_bucket`] ?? row[`${field}_bkt`]

				const trigramsSet = new Set<string>()
				if (Array.isArray(precomputedTri)) {
					for (const t of precomputedTri) {
						if (typeof t === 'string' && /^[a-f0-9]{64}$/.test(t)) {
							trigramsSet.add(t)
						}
					}
				}

				let validToken = ''
				if (typeof precomputedToken === 'string' && precomputedToken) {
					if (/^[a-f0-9]{64}$/.test(precomputedToken)) {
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
		const entry = this.getEntry(row, field)
		if (!entry) {
			// Field is not indexed on this row; return null to signal fallback to default comparator
			return null
		}

		const rangeBuckets = this.options.rangeBuckets || (this.options as any).shadowBuckets
		const bucketConfig = rangeBuckets?.[field]
		if (bucketConfig) {
			const isRangeOp =
				operator === EDataFilterOperator.GreaterThan ||
				operator === EDataFilterOperator.GreaterThanOrEqual ||
				operator === EDataFilterOperator.LessThan ||
				operator === EDataFilterOperator.LessThanOrEqual ||
				operator === EDataFilterOperator.Between

			if (isRangeOp) {
				const eligible = this.resolveBucketsForRange(operator, filterValue, bucketConfig)
				if (entry.bucket !== undefined) {
					return eligible.has(entry.bucket)
				}
				const precomputed = row[`${field}_bucket`] ?? row[`${field}_bkt`]
				if (precomputed !== undefined) {
					return eligible.has(String(precomputed))
				}
				const rawVal = this._getRowFieldValue(row, field)
				if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
					return applyOperator(operator, rawVal, filterValue, this.options)
				}
				return true
			}
		}

		if (operator === EDataFilterOperator.Equal) {
			const queryToken = await this.computeToken(filterValue, field)
			if (entry.token === queryToken) return true
			if (this.options.allowLegacyUnscopedTokens) {
				const legacyToken = await this.computeToken(filterValue)
				return entry.token === legacyToken
			}
			return false
		}

		if (operator === EDataFilterOperator.NotEqual) {
			const queryToken = await this.computeToken(filterValue, field)
			if (entry.token === queryToken) return false
			if (this.options.allowLegacyUnscopedTokens) {
				const legacyToken = await this.computeToken(filterValue)
				return entry.token !== legacyToken
			}
			return true
		}

		if (operator === EDataFilterOperator.In) {
			if (Array.isArray(filterValue) || filterValue instanceof Set) {
				const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
				for (const val of values) {
					const queryToken = await this.computeToken(val, field)
					if (entry.token === queryToken) {
						return true
					}
					if (this.options.allowLegacyUnscopedTokens) {
						const legacyToken = await this.computeToken(val)
						if (entry.token === legacyToken) {
							return true
						}
					}
				}
				// Secondary Plaintext Verification if row has decrypted / plaintext field
				const rawVal = this._getRowFieldValue(row, field)
				if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
					return compareIn(rawVal, filterValue, this.options)
				}
				return false
			}

			// Scalar string: substring search via trigrams
			const normQuery = normalizeIndexTerm(filterValue, this.options)
			if (!normQuery) return true

			// Short query handling (query length < minSearchLength):
			if (normQuery.length < this.minSearchLength) {
				const rawVal = this._getRowFieldValue(row, field)
				if (typeof rawVal === 'string') {
					return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
				}
				// If row is an encrypted envelope, allow candidate through to decryption stage
				return true
			}

			// Substring search via trigrams
			const queryTrigramTokens = await this.computeTrigramTokens(filterValue, field)
			if (queryTrigramTokens.size === 0) return true
			let allMatched = true
			for (const tok of queryTrigramTokens) {
				if (!entry.trigrams.has(tok)) {
					allMatched = false
					break
				}
			}
			if (!allMatched && this.options.allowLegacyUnscopedTokens) {
				const legacyTrigramTokens = await this.computeTrigramTokens(filterValue)
				let legacyAllMatched = true
				for (const tok of legacyTrigramTokens) {
					if (!entry.trigrams.has(tok)) {
						legacyAllMatched = false
						break
					}
				}
				if (!legacyAllMatched) return false
			} else if (!allMatched) {
				return false
			}
			// Stage 2: Secondary Plaintext Verification if row has decrypted / plaintext field
			const rawVal = this._getRowFieldValue(row, field)
			if (typeof rawVal === 'string') {
				return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
			}
			return true
		}

		if (
			operator === EDataFilterOperator.NotIn ||
			operator === 'nin' ||
			operator === 'notin' ||
			operator === 'NotIn'
		) {
			if (Array.isArray(filterValue) || filterValue instanceof Set) {
				const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
				for (const val of values) {
					const queryToken = await this.computeToken(val, field)
					if (entry.token === queryToken) {
						return false
					}
					if (this.options.allowLegacyUnscopedTokens) {
						const legacyToken = await this.computeToken(val)
						if (entry.token === legacyToken) {
							return false
						}
					}
				}
				// Secondary Plaintext Verification if row has decrypted / plaintext field
				const rawVal = this._getRowFieldValue(row, field)
				if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
					return !compareIn(rawVal, filterValue, this.options)
				}
				return true
			}

			const normQuery = normalizeIndexTerm(filterValue, this.options)
			if (!normQuery) return true

			if (normQuery.length < this.minSearchLength) {
				const rawVal = this._getRowFieldValue(row, field)
				if (typeof rawVal === 'string') {
					return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
				}
				return true
			}

			const queryTrigramTokens = await this.computeTrigramTokens(filterValue, field)
			if (queryTrigramTokens.size === 0) return true
			let allInEntry = true
			for (const tok of queryTrigramTokens) {
				if (!entry.trigrams.has(tok)) {
					allInEntry = false
					break
				}
			}
			if (!allInEntry && this.options.allowLegacyUnscopedTokens) {
				const legacyTrigramTokens = await this.computeTrigramTokens(filterValue)
				let legacyAllInEntry = true
				for (const tok of legacyTrigramTokens) {
					if (!entry.trigrams.has(tok)) {
						legacyAllInEntry = false
						break
					}
				}
				if (!legacyAllInEntry) return true
			} else if (!allInEntry) {
				return true
			}
			const rawVal = this._getRowFieldValue(row, field)
			if (typeof rawVal === 'string') {
				return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
			}
			return false
		}

		if (
			operator === EDataFilterOperator.Contains ||
			operator === EDataFilterOperator.Like ||
			operator === 'contains' ||
			operator === 'like'
		) {
			const normQuery = normalizeIndexTerm(filterValue, this.options)
			if (!normQuery) return true

			// Short query handling (query length < minSearchLength):
			if (normQuery.length < this.minSearchLength) {
				const rawVal = this._getRowFieldValue(row, field)
				if (typeof rawVal === 'string') {
					return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
				}
				// If row is an encrypted envelope, allow candidate through to decryption stage
				return true
			}

			// Substring search via trigrams
			const queryTrigramTokens = await this.computeTrigramTokens(filterValue, field)
			if (queryTrigramTokens.size === 0) return true
			let matched = true
			for (const tok of queryTrigramTokens) {
				if (!entry.trigrams.has(tok)) {
					matched = false
					break
				}
			}
			if (!matched && this.options.allowLegacyUnscopedTokens) {
				const legacyTrigramTokens = await this.computeTrigramTokens(filterValue)
				let legacyMatched = true
				for (const tok of legacyTrigramTokens) {
					if (!entry.trigrams.has(tok)) {
						legacyMatched = false
						break
					}
				}
				if (!legacyMatched) return false
			} else if (!matched) {
				return false
			}

			// Stage 2: Secondary Plaintext Verification if row has decrypted / plaintext field
			const rawVal = this._getRowFieldValue(row, field)
			if (typeof rawVal === 'string') {
				return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
			}
			return true
		}

		return null
	}

	private _getRowFieldValue(row: any, key: string): any {
		if (!row || typeof row !== 'object') return undefined
		if (this._decryptedRowResolver) {
			const dec = this._decryptedRowResolver(row)
			if (dec && dec[key] !== undefined && !(typeof dec[key] === 'object' && dec[key] !== null && dec[key].__encrypted === true)) {
				return dec[key]
			}
		}
		if (row[key] !== undefined) {
			const val = row[key]
			if (val && typeof val === 'object' && val.__encrypted === true && this._decryptedRowResolver) {
				const dec = this._decryptedRowResolver(row)
				if (dec && dec[key] !== undefined && !(typeof dec[key] === 'object' && dec[key] !== null && dec[key].__encrypted === true)) {
					return dec[key]
				}
			}
			return val
		}
		if (row.data && typeof row.data === 'object' && row.data[key] !== undefined) {
			const val = row.data[key]
			if (val && typeof val === 'object' && val.__encrypted === true && this._decryptedRowResolver) {
				const dec = this._decryptedRowResolver(row.data)
				if (dec && dec[key] !== undefined && !(typeof dec[key] === 'object' && dec[key] !== null && dec[key].__encrypted === true)) {
					return dec[key]
				}
			}
			return val
		}
		if (key in row) return row[key]
		if (row.data && typeof row.data === 'object' && key in row.data) {
			return row.data[key]
		}
		return undefined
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

		return this._compileEvaluator(norm)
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
			return subFilters.some(sf => this.requiresPostVerification(sf))
		}

		const fields = typeof norm.field === 'object' && norm.field !== null
			? (Array.isArray(norm.field) ? [] : Object.entries(norm.field))
			: []

		if (fields.length === 0) {
			return true
		}

		for (const [key, filterValue] of fields) {
			const bucketConfig = this.options.rangeBuckets?.[key] || (this.options as any)?.shadowBuckets?.[key]
			const isRangeOp =
				op === EDataFilterOperator.GreaterThan ||
				op === EDataFilterOperator.GreaterThanOrEqual ||
				op === EDataFilterOperator.LessThan ||
				op === EDataFilterOperator.LessThanOrEqual ||
				op === EDataFilterOperator.Between

			// 1. Range buckets on coarse buckets always have potential false positives
			if (bucketConfig && (isRangeOp || op === EDataFilterOperator.Equal || op === EDataFilterOperator.In)) {
				return true
			}

			// 2. Substring / Like / Contains query always requires post-verification (trigrams or short query)
			if (
				op === EDataFilterOperator.Contains ||
				op === EDataFilterOperator.Like ||
				(op as any) === 'contains' ||
				(op as any) === 'like'
			) {
				return true
			}

			// 3. String query in In / NotIn (which acts as substring search)
			if (
				(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn || (op as any) === 'in' || (op as any) === 'notIn') &&
				!(Array.isArray(filterValue) || filterValue instanceof Set)
			) {
				return true
			}

			// 4. Short query (< minSearchLength) on string term
			if (typeof filterValue === 'string') {
				const normQuery = normalizeIndexTerm(filterValue, this.options)
				if (normQuery.length < this.minSearchLength) {
					return true
				}
			}

			// 5. Unindexed field when indexed whitelist is defined
			const isExplicitlyIndexed = this._indexedFields.size > 0 && this._indexedFields.has(key)
			if (!isExplicitlyIndexed && this._indexedFields.size > 0) {
				return true
			}

			// 6. Any non-equality operator on blind index requires verification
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

	private async _compileEvaluator(filter: IDataFilter): Promise<((row: any) => boolean) | null> {
		if (!filter || filter.active === false) return null

		const op = filter.operator
		const isCompoundAnd = op === EDataFilterOperator.And
		const isCompoundOr = op === EDataFilterOperator.Or
		const isCompoundNand = op === EDataFilterOperator.Nand
		const isCompoundNor = op === EDataFilterOperator.Nor

		// Apply De Morgan transformation for NOR and NAND compound filters over searchable indices
		if (isCompoundNor) {
			const subFilters: IDataFilter[] = Array.isArray(filter.field)
				? (filter.field as IDataFilter[])
				: (typeof filter.field === 'object' && filter.field !== null ? Object.values(filter.field as Record<string, any>) : [])

			const deMorganEquivalent: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: subFilters.map(sf => negateFilterNode(sf)),
				active: true
			}
			return this._compileEvaluator(deMorganEquivalent)
		}

		if (isCompoundNand) {
			const subFilters: IDataFilter[] = Array.isArray(filter.field)
				? (filter.field as IDataFilter[])
				: (typeof filter.field === 'object' && filter.field !== null ? Object.values(filter.field as Record<string, any>) : [])

			const deMorganEquivalent: IDataFilter = {
				operator: EDataFilterOperator.Or,
				field: subFilters.map(sf => negateFilterNode(sf)),
				active: true
			}
			return this._compileEvaluator(deMorganEquivalent)
		}

		// Handle compound filters (and, or)
		if (isCompoundAnd || isCompoundOr) {
			const subFilters: IDataFilter[] = Array.isArray(filter.field)
				? (filter.field as IDataFilter[])
				: (typeof filter.field === 'object' ? Object.values(filter.field as Record<string, any>) : [])

			const evaluators = await Promise.all(
				subFilters.map(sf => this._compileEvaluator(sf))
			)

			// In AND compounds, sort evaluators so indexed checks run before unindexed checks
			let orderedEvaluators = evaluators
			if (isCompoundAnd) {
				orderedEvaluators = [...evaluators].sort((a, b) => {
					const aIndexed = a && (a as any).isIndexed ? 1 : 0
					const bIndexed = b && (b as any).isIndexed ? 1 : 0
					return bIndexed - aIndexed
				})
			}

			const compoundEvaluator = (row: any) => {
				if (isCompoundAnd) {
					// All subfilters must evaluate to true; null or unhandled evaluators are NEVER treated as true!
					for (const ev of orderedEvaluators) {
						if (!ev || !ev(row)) return false
					}
					return true
				}
				if (isCompoundOr) {
					for (const ev of orderedEvaluators) {
						if (ev && ev(row)) return true
					}
					return false
				}
				return true
			}

			;(compoundEvaluator as any).isIndexed = evaluators.some(ev => ev && (ev as any).isIndexed)
			return compoundEvaluator
		}

		if (filter.field && typeof filter.field === 'object' && ('operator' in filter.field || 'and' in filter.field || 'or' in filter.field)) {
			const nested = normalizeFilter(filter.field)
			return nested ? this._compileEvaluator(nested) : null
		}

		const fieldObj = filter.field as Record<string, any>
		if (!fieldObj || typeof fieldObj !== 'object') return null

		const checks: Array<{ isIndexed: boolean; fn: (row: any) => boolean }> = []

		for (const key of Object.keys(fieldObj)) {
			const filterValue = fieldObj[key]

			const rangeBuckets = this.options.rangeBuckets || (this.options as any).shadowBuckets
			const bucketConfig = rangeBuckets?.[key]
			const isRangeOp =
				op === EDataFilterOperator.GreaterThan ||
				op === EDataFilterOperator.GreaterThanOrEqual ||
				op === EDataFilterOperator.LessThan ||
				op === EDataFilterOperator.LessThanOrEqual ||
				op === EDataFilterOperator.Between

			if (bucketConfig && (isRangeOp || op === EDataFilterOperator.Equal || op === EDataFilterOperator.In)) {
				const eligibleBuckets = this.resolveBucketsForRange(op, filterValue, bucketConfig, this.getBucketsForField(key))
				checks.push({
					isIndexed: true,
					fn: (row: any) => {
						const rawVal = this._getRowFieldValue(row, key)
						if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
							return applyOperator(op, rawVal, filterValue, this.options)
						}
						const entry = this.getEntry(row, key)
						if (entry && entry.bucket !== undefined) {
							return eligibleBuckets.has(entry.bucket)
						}
						const precomputed = row[`${key}_bucket`] ?? row[`${key}_bkt`]
						if (precomputed !== undefined) {
							return eligibleBuckets.has(String(precomputed))
						}
						return true
					}
				})
				continue
			}

			const isBlindIndexOp =
				op === EDataFilterOperator.Equal ||
				op === EDataFilterOperator.NotEqual ||
				op === EDataFilterOperator.In ||
				op === EDataFilterOperator.NotIn ||
				op === EDataFilterOperator.Contains ||
				op === EDataFilterOperator.Like

			const isExplicitlyIndexed = this._indexedFields.size > 0 && this._indexedFields.has(key)
			const isWhitelistEmpty = this._indexedFields.size === 0

			if (isExplicitlyIndexed && isBlindIndexOp) {
				if (op === EDataFilterOperator.Equal) {
					const queryToken = await this.computeToken(filterValue, key)
					const legacyToken = this.options.allowLegacyUnscopedTokens
						? await this.computeToken(filterValue)
						: undefined
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (!entry) return false
							if (entry.token === queryToken) return true
							return legacyToken !== undefined && entry.token === legacyToken
						}
					})
				} else if (op === EDataFilterOperator.NotEqual) {
					const queryToken = await this.computeToken(filterValue, key)
					const legacyToken = this.options.allowLegacyUnscopedTokens
						? await this.computeToken(filterValue)
						: undefined
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (!entry) return true
							if (entry.token === queryToken) return false
							if (legacyToken !== undefined && entry.token === legacyToken) return false
							return true
						}
					})
				} else if (op === EDataFilterOperator.In) {
					if (Array.isArray(filterValue) || filterValue instanceof Set) {
						const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
						const tokens = await Promise.all(values.map(v => this.computeToken(v, key)))
						const legacyTokens = this.options.allowLegacyUnscopedTokens
							? await Promise.all(values.map(v => this.computeToken(v)))
							: []
						const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const entry = this.getEntry(row, key)
								if (entry && tokenSet.has(entry.token)) return true
								const rawVal = this._getRowFieldValue(row, key)
								if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
									return compareIn(rawVal, filterValue, this.options)
								}
								return false
							}
						})
					} else {
						const normQuery = normalizeIndexTerm(filterValue, this.options)
						if (!normQuery) {
							checks.push({ isIndexed: true, fn: () => true })
						} else if (normQuery.length < this.minSearchLength) {
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									return true
								}
							})
						} else {
							const queryTrigramTokens = await this.computeTrigramTokens(filterValue, key)
							const legacyTrigramTokens = this.options.allowLegacyUnscopedTokens
								? await this.computeTrigramTokens(filterValue)
								: undefined
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									const entry = this.getEntry(row, key)
									if (!entry) return false
									let matched = true
									for (const tok of queryTrigramTokens) {
										if (!entry.trigrams.has(tok)) {
											matched = false
											break
										}
									}
									if (!matched && legacyTrigramTokens) {
										let legacyMatched = true
										for (const tok of legacyTrigramTokens) {
											if (!entry.trigrams.has(tok)) {
												legacyMatched = false
												break
											}
										}
										if (!legacyMatched) return false
									} else if (!matched) {
										return false
									}
									return true
								}
							})
						}
					}
				} else if (op === EDataFilterOperator.NotIn) {
					if (Array.isArray(filterValue) || filterValue instanceof Set) {
						const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
						const tokens = await Promise.all(values.map(v => this.computeToken(v, key)))
						const legacyTokens = this.options.allowLegacyUnscopedTokens
							? await Promise.all(values.map(v => this.computeToken(v)))
							: []
						const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const entry = this.getEntry(row, key)
								if (entry && tokenSet.has(entry.token)) return false
								const rawVal = this._getRowFieldValue(row, key)
								if (rawVal !== undefined && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
									return !compareIn(rawVal, filterValue, this.options)
								}
								return true
							}
						})
					} else {
						const normQuery = normalizeIndexTerm(filterValue, this.options)
						if (!normQuery) {
							checks.push({ isIndexed: true, fn: () => true })
						} else if (normQuery.length < this.minSearchLength) {
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									return true
								}
							})
						} else {
							const queryTrigramTokens = await this.computeTrigramTokens(filterValue, key)
							const legacyTrigramTokens = this.options.allowLegacyUnscopedTokens
								? await this.computeTrigramTokens(filterValue)
								: undefined
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									const entry = this.getEntry(row, key)
									if (!entry) return true
									let hasMismatch = false
									for (const tok of queryTrigramTokens) {
										if (!entry.trigrams.has(tok)) {
											hasMismatch = true
											break
										}
									}
									if (hasMismatch && legacyTrigramTokens) {
										let legacyMismatch = false
										for (const tok of legacyTrigramTokens) {
											if (!entry.trigrams.has(tok)) {
												legacyMismatch = true
												break
											}
										}
										if (legacyMismatch) return true
									} else if (hasMismatch) {
										return true
									}
									return false
								}
							})
						}
					}
				} else if (
					op === EDataFilterOperator.Contains ||
					op === EDataFilterOperator.Like
				) {
					const normQuery = normalizeIndexTerm(filterValue, this.options)
					if (!normQuery) {
						checks.push({ isIndexed: true, fn: () => true })
					} else if (normQuery.length < this.minSearchLength) {
						// Short query handling: candidate pass-through for ciphertext, exact check for plaintext
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const rawVal = this._getRowFieldValue(row, key)
								if (typeof rawVal === 'string') {
									return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
								}
								return true
							}
						})
					} else {
						const queryTrigrams = await this.computeTrigramTokens(filterValue, key)
						const legacyTrigrams = this.options.allowLegacyUnscopedTokens
							? await this.computeTrigramTokens(filterValue)
							: undefined
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const rawVal = this._getRowFieldValue(row, key)
								if (typeof rawVal === 'string') {
									return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
								}
								const entry = this.getEntry(row, key)
								if (!entry) return false
								let matched = true
								for (const t of queryTrigrams) {
									if (!entry.trigrams.has(t)) {
										matched = false
										break
									}
								}
								if (!matched && legacyTrigrams) {
									let legacyMatched = true
									for (const t of legacyTrigrams) {
										if (!entry.trigrams.has(t)) {
											legacyMatched = false
											break
										}
									}
									if (!legacyMatched) return false
								} else if (!matched) {
									return false
								}
								return true
							}
						})
					}
				}
			} else if (isWhitelistEmpty && isBlindIndexOp) {
				// When whitelist is empty, try blind index entry first, fallback to row field
				if (op === EDataFilterOperator.Equal) {
					const queryToken = await this.computeToken(filterValue, key)
					const legacyToken = this.options.allowLegacyUnscopedTokens
						? await this.computeToken(filterValue)
						: undefined
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) {
								if (entry.token === queryToken) return true
								return legacyToken !== undefined && entry.token === legacyToken
							}
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
						}
					})
				} else if (op === EDataFilterOperator.NotEqual) {
					const queryToken = await this.computeToken(filterValue, key)
					const legacyToken = this.options.allowLegacyUnscopedTokens
						? await this.computeToken(filterValue)
						: undefined
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) {
								if (entry.token === queryToken) return false
								if (legacyToken !== undefined && entry.token === legacyToken) return false
								return true
							}
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
						}
					})
				} else if (op === EDataFilterOperator.In) {
					if (Array.isArray(filterValue) || filterValue instanceof Set) {
						const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
						const tokens = await Promise.all(values.map(v => this.computeToken(v, key)))
						const legacyTokens = this.options.allowLegacyUnscopedTokens
							? await Promise.all(values.map(v => this.computeToken(v)))
							: []
						const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const entry = this.getEntry(row, key)
								if (entry) return tokenSet.has(entry.token)
								return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
							}
						})
					} else {
						// Scalar string: trigram substring matching
						const normQuery = normalizeIndexTerm(filterValue, this.options)
						if (!normQuery) {
							checks.push({ isIndexed: true, fn: () => true })
						} else if (normQuery.length < this.minSearchLength) {
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const entry = this.getEntry(row, key)
									if (entry) {
										const rawVal = this._getRowFieldValue(row, key)
										if (typeof rawVal === 'string') {
											return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
										}
										return true
									}
									return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
								}
							})
						} else {
							const queryTrigramTokens = await this.computeTrigramTokens(filterValue, key)
							const legacyTrigramTokens = this.options.allowLegacyUnscopedTokens
								? await this.computeTrigramTokens(filterValue)
								: undefined
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const entry = this.getEntry(row, key)
									if (!entry) {
										return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
									}
									let matched = true
									for (const tok of queryTrigramTokens) {
										if (!entry.trigrams.has(tok)) {
											matched = false
											break
										}
									}
									if (!matched && legacyTrigramTokens) {
										let legacyMatched = true
										for (const tok of legacyTrigramTokens) {
											if (!entry.trigrams.has(tok)) {
												legacyMatched = false
												break
											}
										}
										if (!legacyMatched) return false
									} else if (!matched) {
										return false
									}
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									return true
								}
							})
						}
					}
				} else if (op === EDataFilterOperator.NotIn) {
					if (Array.isArray(filterValue) || filterValue instanceof Set) {
						const values = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
						const tokens = await Promise.all(values.map(v => this.computeToken(v, key)))
						const legacyTokens = this.options.allowLegacyUnscopedTokens
							? await Promise.all(values.map(v => this.computeToken(v)))
							: []
						const tokenSet = new Set([...tokens, ...legacyTokens].filter(Boolean))
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const entry = this.getEntry(row, key)
								if (entry) return !tokenSet.has(entry.token)
								return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
							}
						})
					} else {
						// Scalar string: trigram substring matching negation
						const normQuery = normalizeIndexTerm(filterValue, this.options)
						if (!normQuery) {
							checks.push({ isIndexed: true, fn: () => true })
						} else if (normQuery.length < this.minSearchLength) {
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const entry = this.getEntry(row, key)
									if (entry) {
										const rawVal = this._getRowFieldValue(row, key)
										if (typeof rawVal === 'string') {
											return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
										}
										return true
									}
									return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
								}
							})
						} else {
							const queryTrigramTokens = await this.computeTrigramTokens(filterValue, key)
							const legacyTrigramTokens = this.options.allowLegacyUnscopedTokens
								? await this.computeTrigramTokens(filterValue)
								: undefined
							checks.push({
								isIndexed: true,
								fn: (row: any) => {
									const entry = this.getEntry(row, key)
									if (!entry) {
										return applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
									}
									let hasMismatch = false
									for (const tok of queryTrigramTokens) {
										if (!entry.trigrams.has(tok)) {
											hasMismatch = true
											break
										}
									}
									if (hasMismatch && legacyTrigramTokens) {
										let legacyMismatch = false
										for (const tok of legacyTrigramTokens) {
											if (!entry.trigrams.has(tok)) {
												legacyMismatch = true
												break
											}
										}
										if (legacyMismatch) return true
									} else if (hasMismatch) {
										return true
									}
									const rawVal = this._getRowFieldValue(row, key)
									if (typeof rawVal === 'string') {
										return !normalizeIndexTerm(rawVal, this.options).includes(normQuery)
									}
									return false
								}
							})
						}
					}
				} else if (
					op === EDataFilterOperator.Contains ||
					op === EDataFilterOperator.Like
				) {
					const normQuery = normalizeIndexTerm(filterValue, this.options)
					if (!normQuery) {
						checks.push({ isIndexed: true, fn: () => true })
					} else if (normQuery.length < this.minSearchLength) {
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const rawVal = this._getRowFieldValue(row, key)
								if (typeof rawVal === 'string') {
									return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
								}
								return true
							}
						})
					} else {
						const queryTrigrams = await this.computeTrigramTokens(filterValue, key)
						const legacyTrigrams = this.options.allowLegacyUnscopedTokens
							? await this.computeTrigramTokens(filterValue)
							: undefined
						checks.push({
							isIndexed: true,
							fn: (row: any) => {
								const entry = this.getEntry(row, key)
								if (entry) {
									let matched = true
									for (const t of queryTrigrams) {
										if (!entry.trigrams.has(t)) {
											matched = false
											break
										}
									}
									if (!matched && legacyTrigrams) {
										let legacyMatched = true
										for (const t of legacyTrigrams) {
											if (!entry.trigrams.has(t)) {
												legacyMatched = false
												break
											}
										}
										if (!legacyMatched) return false
									} else if (!matched) {
										return false
									}
								}
								const rawVal = this._getRowFieldValue(row, key)
								if (typeof rawVal === 'string') {
									return normalizeIndexTerm(rawVal, this.options).includes(normQuery)
								}
								return entry ? true : applyOperator(op, this._getRowFieldValue(row, key), filterValue, this.options)
							}
						})
					}
				}
			} else {
				// Unindexed field or non-blind-index operator: evaluate in memory on row
				checks.push({
					isIndexed: false,
					fn: (row: any) => {
						const rowVal = this._getRowFieldValue(row, key)
						return applyOperator(op, rowVal, filterValue, this.options)
					}
				})
			}
		}

		if (checks.length === 0) return null

		// Sort checks so indexed checks run first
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
}

