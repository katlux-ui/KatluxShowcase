import type { IDataFilter, TKeyProvider } from '../types'
import { EDataFilterOperator } from '../types'
import { getSubtleCrypto } from './cryptoUtils'
import { CKeyManager } from './CKeyManager'
import { applyOperator, normalizeFilter } from '../utils/filterLogic'

const textEncoder = new TextEncoder()

/**
 * Normalizes text for consistent deterministic blind indexing (lowercased, trimmed, NFKC normalized).
 */
export function normalizeIndexTerm(value: any): string {
	if (value === null || value === undefined) return ''
	return String(value).normalize('NFKC').trim().toLowerCase()
}

/**
 * Extracts 3-character trigrams from a string for substring search.
 */
export function extractTrigrams(value: any): string[] {
	const normalized = normalizeIndexTerm(value)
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

	constructor(keyMaterial: TKeyProvider, fields: string[] = []) {
		if (!keyMaterial) {
			throw new Error('[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY: CSearchIndex requires a dedicated HMAC key.')
		}
		this._rawKeyMaterial = keyMaterial
		this._indexedFields = new Set(fields)
	}

	get indexedFields(): readonly string[] {
		return Array.from(this._indexedFields)
	}

	setFields(fields: string[]): void {
		this._indexedFields = new Set(fields)
	}

	private async _getHmacKey(): Promise<CryptoKey> {
		if (this._hmacKey) return this._hmacKey
		this._hmacKey = await CKeyManager.deriveBlindIndexHmacKey(this._rawKeyMaterial)
		return this._hmacKey
	}

	/**
	 * Computes a deterministic HMAC-SHA256 token for a term.
	 */
	async computeToken(term: any): Promise<string> {
		const normalized = normalizeIndexTerm(term)
		if (!normalized) return ''
		const key = await this._getHmacKey()
		return CKeyManager.computeBlindIndex(normalized, key)
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for a term using the configured HMAC key.
	 * Performs Unicode NFKC normalization, trimming, and lowercasing.
	 */
	async computeBlindIndex(term: any): Promise<string> {
		return this.computeToken(term)
	}

	/**
	 * Computes HMAC-SHA256 tokens for all trigrams of a term.
	 */
	async computeTrigramTokens(term: any): Promise<Set<string>> {
		const trigrams = extractTrigrams(term)
		const tokenList = await Promise.all(trigrams.map(tri => this.computeToken(tri)))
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

			if (rawVal !== undefined && rawVal !== null && !(rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true)) {
				const token = await this.computeToken(rawVal)
				const trigrams = await this.computeTrigramTokens(rawVal)
				fieldMap.set(field, { token, trigrams })
			} else if (rawVal && typeof rawVal === 'object' && rawVal.__encrypted === true) {
				// Check for pre-computed blind index token columns on the row (e.g. tin_bidx or tin_token)
				const precomputedToken = row[`${field}_bidx`] || row[`${field}_token`]
				if (typeof precomputedToken === 'string' && precomputedToken) {
					fieldMap.set(field, { token: precomputedToken, trigrams: new Set() })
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

		if (operator === EDataFilterOperator.Equal || operator === '==' as any) {
			const queryToken = await this.computeToken(filterValue)
			return entry.token === queryToken
		}

		if (operator === EDataFilterOperator.NotEqual || operator === '!=' as any) {
			const queryToken = await this.computeToken(filterValue)
			return entry.token !== queryToken
		}

		if (operator === EDataFilterOperator.In || operator === 'in' as any) {
			// Substring search via trigrams
			const queryTrigramTokens = await this.computeTrigramTokens(filterValue)
			if (queryTrigramTokens.size === 0) return true
			for (const tok of queryTrigramTokens) {
				if (!entry.trigrams.has(tok)) {
					return false
				}
			}
			return true
		}

		if (operator === EDataFilterOperator.NotIn || operator === 'notIn' as any || operator === 'nin' as any) {
			const queryTrigramTokens = await this.computeTrigramTokens(filterValue)
			if (queryTrigramTokens.size === 0) return false
			for (const tok of queryTrigramTokens) {
				if (!entry.trigrams.has(tok)) {
					return true
				}
			}
			return false
		}

		return null
	}

	private _getRowFieldValue(row: any, key: string): any {
		if (!row || typeof row !== 'object') return undefined
		if (row[key] !== undefined) return row[key]
		if (row.data && typeof row.data === 'object' && row.data[key] !== undefined) {
			return row.data[key]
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

	private async _compileEvaluator(filter: IDataFilter): Promise<((row: any) => boolean) | null> {
		if (!filter || filter.active === false) return null

		const op = filter.operator

		// Handle compound filters (and, or, nand, nor)
		if (
			op === EDataFilterOperator.And ||
			op === EDataFilterOperator.Or ||
			op === EDataFilterOperator.Nand ||
			op === EDataFilterOperator.Nor ||
			op === 'and' ||
			op === 'or' ||
			op === 'nand' ||
			op === 'nor'
		) {
			const subFilters: IDataFilter[] = Array.isArray(filter.field)
				? (filter.field as IDataFilter[])
				: (typeof filter.field === 'object' ? Object.values(filter.field as Record<string, any>) : [])

			const evaluators = await Promise.all(
				subFilters.map(sf => this._compileEvaluator(sf))
			)

			const isCompoundAnd = op === EDataFilterOperator.And || op === 'and'
			const isCompoundOr = op === EDataFilterOperator.Or || op === 'or'
			const isCompoundNand = op === EDataFilterOperator.Nand || op === 'nand'
			const isCompoundNor = op === EDataFilterOperator.Nor || op === 'nor'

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
				if (isCompoundNand) {
					for (const ev of orderedEvaluators) {
						if (!ev || !ev(row)) return true
					}
					return false
				}
				if (isCompoundNor) {
					for (const ev of orderedEvaluators) {
						if (ev && ev(row)) return false
					}
					return true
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
			const isBlindIndexOp =
				op === EDataFilterOperator.Equal || (op as any) === '==' ||
				op === EDataFilterOperator.NotEqual || (op as any) === '!=' ||
				op === EDataFilterOperator.In || (op as any) === 'in' ||
				op === EDataFilterOperator.NotIn || (op as any) === 'notIn' || (op as any) === 'nin'

			const isExplicitlyIndexed = this._indexedFields.size > 0 && this._indexedFields.has(key)
			const isWhitelistEmpty = this._indexedFields.size === 0

			if (isExplicitlyIndexed && isBlindIndexOp) {
				if (op === EDataFilterOperator.Equal || (op as any) === '==') {
					const queryToken = await this.computeToken(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							return entry ? entry.token === queryToken : false
						}
					})
				} else if (op === EDataFilterOperator.NotEqual || (op as any) === '!=') {
					const queryToken = await this.computeToken(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							return entry ? entry.token !== queryToken : true
						}
					})
				} else if (op === EDataFilterOperator.In || (op as any) === 'in') {
					const queryTrigrams = await this.computeTrigramTokens(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (!entry) return false
							for (const t of queryTrigrams) {
								if (!entry.trigrams.has(t)) return false
							}
							return true
						}
					})
				} else if (op === EDataFilterOperator.NotIn || (op as any) === 'notIn' || (op as any) === 'nin') {
					const queryTrigrams = await this.computeTrigramTokens(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (!entry) return true
							for (const t of queryTrigrams) {
								if (!entry.trigrams.has(t)) return true
							}
							return false
						}
					})
				}
			} else if (isWhitelistEmpty && isBlindIndexOp) {
				// When whitelist is empty, try blind index entry first, fallback to row field
				if (op === EDataFilterOperator.Equal || (op as any) === '==') {
					const queryToken = await this.computeToken(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) return entry.token === queryToken
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue)
						}
					})
				} else if (op === EDataFilterOperator.NotEqual || (op as any) === '!=') {
					const queryToken = await this.computeToken(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) return entry.token !== queryToken
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue)
						}
					})
				} else if (op === EDataFilterOperator.In || (op as any) === 'in') {
					const queryTrigrams = await this.computeTrigramTokens(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) {
								for (const t of queryTrigrams) {
									if (!entry.trigrams.has(t)) return false
								}
								return true
							}
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue)
						}
					})
				} else if (op === EDataFilterOperator.NotIn || (op as any) === 'notIn' || (op as any) === 'nin') {
					const queryTrigrams = await this.computeTrigramTokens(filterValue)
					checks.push({
						isIndexed: true,
						fn: (row: any) => {
							const entry = this.getEntry(row, key)
							if (entry) {
								for (const t of queryTrigrams) {
									if (!entry.trigrams.has(t)) return true
								}
								return false
							}
							return applyOperator(op, this._getRowFieldValue(row, key), filterValue)
						}
					})
				}
			} else {
				// Unindexed field or non-blind-index operator: evaluate in memory on row
				checks.push({
					isIndexed: false,
					fn: (row: any) => {
						const rowVal = this._getRowFieldValue(row, key)
						return applyOperator(op, rowVal, filterValue)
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

