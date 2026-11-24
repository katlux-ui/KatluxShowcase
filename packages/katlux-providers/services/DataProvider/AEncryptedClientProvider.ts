import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataProviderOptions, IProviderEncryptionOptions, TKeyProvider, IDataFilter, IDataSort } from '../types'
import {
	clearCachedCipherProvider,
	decryptPageRows,
	encryptRows,
	encryptRowsChunked,
	getCipherProvider,
	buildEncryptionContext,
	type ISetDataChunkedOptions
} from './encryptionHelpers'
import { CSearchIndex } from '../EncryptionProvider/CSearchIndex'
import { areKeysIdentical } from '../EncryptionProvider/cryptoUtils'
import { isEncryptedPayload, extractFilterFieldNames } from '../utils/filterLogic'
import { CLruMap } from './dataProviderHelpers/CLruMap'

export abstract class AEncryptedClientProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	encryption?: IProviderEncryptionOptions
	protected _searchIndex?: CSearchIndex
	protected _decryptedRefCache: WeakMap<object, TRow> = new WeakMap()
	protected _idToEncryptedRef: Map<string | number, object> = new Map()
	protected _decryptedCache: Map<string | number, TRow> = new CLruMap(5000, (evictedId) => {
		const ref = this._idToEncryptedRef.get(evictedId)
		if (ref) {
			this._decryptedRefCache.delete(ref)
			this._idToEncryptedRef.delete(evictedId)
		}
	})

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
			this._initSearchIndex()
			this._warmupKeyAsync()
		}
	}

	get isEncryptionEnabled(): boolean {
		return Boolean(this.encryption?.enabled)
	}

	get searchIndex(): CSearchIndex | undefined {
		return this._searchIndex
	}

	protected _deleteCacheIdVariants(map: Map<string | number, TRow>, id: unknown): void {
		if (id === undefined || id === null) return
		map.delete(id as string | number)
		map.delete(String(id))
		if (typeof id === 'string' && id !== '') {
			const num = Number(id)
			if (Number.isFinite(num) && String(num) === id) {
				map.delete(num)
			}
		}
	}

	protected _containsEncryptedPayload(row: any): boolean {
		if (!row || typeof row !== 'object') return false
		if (row.__encrypted === true) return true
		const fields = this.encryption?.fields
		if (fields && fields.length > 0) {
			return fields.some(f => {
				const val = row[f]
				return val !== null && typeof val === 'object' && val.__encrypted === true
			})
		}
		return false
	}

	getDecryptedRow(rowOrId: any): TRow | undefined {
		if (rowOrId === undefined || rowOrId === null) return undefined
		if (typeof rowOrId === 'object') {
			const ref = this._decryptedRefCache.get(rowOrId)
			if (ref && !this._containsEncryptedPayload(ref)) return ref
			const id = (rowOrId as any)[this.idKey] ?? (rowOrId as any).id ?? (rowOrId as any)._id
			if (id !== undefined && id !== null && this._decryptedCache.has(id)) {
				const cached = this._decryptedCache.get(id)
				if (cached && !this._containsEncryptedPayload(cached)) return cached
			}
			return undefined
		}
		if (this._decryptedCache.has(rowOrId)) {
			const cached = this._decryptedCache.get(rowOrId)
			if (cached && !this._containsEncryptedPayload(cached)) return cached
		}
		return undefined
	}

	cacheDecryptedRow(rowOrId: any, decryptedRow: TRow): void {
		if (this._containsEncryptedPayload(decryptedRow)) return
		if (rowOrId && typeof rowOrId === 'object') {
			this._decryptedRefCache.set(rowOrId, decryptedRow)
			const id = (rowOrId as any)[this.idKey] ?? (rowOrId as any).id ?? (rowOrId as any)._id
			if (id !== undefined && id !== null) {
				this._idToEncryptedRef.set(id, rowOrId)
				this._decryptedCache.set(id, decryptedRow)
			}
		} else if (rowOrId !== undefined && rowOrId !== null) {
			this._decryptedCache.set(rowOrId, decryptedRow)
		}
	}

	clearDecryptedCache(): void {
		this._decryptedCache.clear()
		this._idToEncryptedRef.clear()
		this._decryptedRefCache = new WeakMap()
	}

	/**
	 * Invalidate cached decrypted representations for a single row or row ID.
	 */
	invalidateDecryptedRow(rowOrId: any): void {
		if (rowOrId === undefined || rowOrId === null) {
			return
		}
		if (typeof rowOrId === 'object') {
			this._decryptedRefCache.delete(rowOrId)
			const idKey = this.idKey || 'id'
			const rowId = rowOrId[idKey] ?? rowOrId.id ?? rowOrId._id
			this._deleteCacheIdVariants(this._decryptedCache, rowId)
			if (rowId !== undefined && rowId !== null) {
				this._idToEncryptedRef.delete(rowId)
			}
			return
		}
		const ref = this._idToEncryptedRef.get(rowOrId)
		if (ref) {
			this._decryptedRefCache.delete(ref)
			this._idToEncryptedRef.delete(rowOrId)
		}
		this._deleteCacheIdVariants(this._decryptedCache, rowOrId)
	}

	/**
	 * Evicts a single row or row ID from both `_decryptedCache` and `_decryptedRefCache`.
	 */
	evictDecryptedRow(rowOrId: any): void {
		this.invalidateDecryptedRow(rowOrId)
	}

	private async _forEachChunk<T>(
		items: T[],
		options: { chunkSize?: number; isStale?: () => boolean } | undefined,
		fn: (chunk: T[]) => Promise<void>
	): Promise<void> {
		const chunkSize = options?.chunkSize ?? 100
		for (let offset = 0; offset < items.length; offset += chunkSize) {
			if (options?.isStale?.()) return
			const chunk = items.slice(offset, offset + chunkSize)
			await fn(chunk)
			if (options?.isStale?.()) return
			if (offset + chunkSize < items.length) {
				await new Promise<void>(resolve => setTimeout(resolve, 0))
			}
		}
	}

	async populateDecryptedCache(rows: TRow[], options?: { chunkSize?: number; isStale?: () => boolean }): Promise<void> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) return
		try {
			await this._forEachChunk(rows, options, async (chunk) => {
				const { rows: decrypted, decrypted: success } = await this.decryptRows(chunk)
				if (options?.isStale?.()) return
				if (success && decrypted) {
					for (let i = 0; i < chunk.length; i++) {
						this.cacheDecryptedRow(chunk[i], decrypted[i])
					}
				}
			})
		} catch (err) {
			console.warn('[Katlux Providers] Failed to populate decrypted cache:', err)
		}
	}

	isFieldEncrypted(field: string, sampleRows?: TRow[]): boolean {
		if (!this.isEncryptionEnabled) return false
		if (this.encryption?.fields && this.encryption.fields.includes(field)) return true
		if (sampleRows && sampleRows.length > 0) {
			return sampleRows.some(r => isEncryptedPayload((r as any)?.[field]))
		}
		return false
	}

	warnIfEncryptedFilterWithoutSupport(filter: IDataFilter | any, sampleRows?: TRow[]): void {
		if (!this.isEncryptionEnabled || !filter || filter.active === false) return
		const filterFields = extractFilterFieldNames(filter)
		const hasDecryptedCache = Boolean(this.encryption?.decryptedCache)
		const hasBlindIndex = Boolean(this.searchIndex)
		const rangeBuckets = (this.encryption as any)?.rangeBuckets || (this.encryption as any)?.shadowBuckets

		for (const field of filterFields) {
			if (this.isFieldEncrypted(field, sampleRows)) {
				const isIndexedInSearch = hasBlindIndex && this.searchIndex?.isFieldIndexed?.(field)
				const hasBucket = Boolean(rangeBuckets?.[field])
				if (!hasDecryptedCache && !isIndexedInSearch && !hasBucket) {
					console.warn(
						`[Katlux Providers] Filtering on encrypted field "${field}" without a searchIndex or decryptedCache is not supported. Encrypted records cannot be evaluated against plaintext filter values.`
					)
				}
			}
		}
	}

	protected override _guardEncryptedSorting(sortList: IDataSort[]): void {
		if (!sortList || sortList.length === 0) return
		const encryption = this.encryption || this._options?.encryption
		if (!encryption || encryption.enabled === false || !Array.isArray(encryption.fields)) return

		const rangeBuckets = (encryption as any).rangeBuckets || (encryption as any).shadowBuckets
		const hasDecryptedCache = Boolean(encryption.decryptedCache)
		for (const sortItem of sortList) {
			if (sortItem?.field && encryption.fields.includes(sortItem.field)) {
				const hasShadowBucket = Boolean(rangeBuckets?.[sortItem.field])
				if (!hasShadowBucket && !hasDecryptedCache) {
					console.warn(
						`[Katlux Providers] Warning: Direct sorting on encrypted column "${sortItem.field}" is not supported without shadow buckets (TASK-031) or decryptedCache. Sorting AES-GCM ciphertexts produces non-deterministic or meaningless order.`
					)
				}
			}
		}
	}

	private _warmupKeyAsync(): void {
		if (this.encryption?.enabled) {
			const cipher = getCipherProvider(this.encryption)
			if (cipher && typeof cipher.warmupKey === 'function') {
				const ctx = buildEncryptionContext(this.encryption, undefined, this.idKey)
				cipher.warmupKey(ctx).catch(() => {})
			}
		}
	}

	protected _initSearchIndex(): void {
		if (this.encryption?.key && this.encryption?.hmacKey && areKeysIdentical(this.encryption.key, this.encryption.hmacKey)) {
			throw new Error('[AEncryptedClientProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		const rangeBuckets = (this.encryption as any)?.rangeBuckets || (this.encryption as any)?.shadowBuckets
		if (this.encryption?.enabled && (this.encryption.searchIndex || rangeBuckets)) {
			if (this.encryption.searchIndex && !this.encryption.hmacKey) {
				throw new Error('[AEncryptedClientProvider] ERR_BIDX_MISSING_HMAC_KEY: searchIndex requires a dedicated hmacKey to be configured.')
			}
			const keyMaterial = this.encryption.hmacKey || 'shadow-range-bucket-placeholder-key'
			if (keyMaterial && !(typeof keyMaterial === 'object' && keyMaterial !== null && 'publicKey' in keyMaterial)) {
				const fields = Array.from(new Set([
					...(this.encryption.fields || []),
					...Object.keys(rangeBuckets || {})
				]))
				this._searchIndex = new CSearchIndex(
					keyMaterial as TKeyProvider,
					fields,
					{
						minSearchLength: this.encryption.minSearchLength ?? 3,
						rangeBuckets,
						idKey: this.idKey,
						allowLegacyUnscopedTokens: this.encryption.allowLegacyUnscopedTokens ?? false,
						locale: this.encryption.locale,
						asciiFold: this.encryption.asciiFold,
						normalizer: this.encryption.normalizer,
						kdfIterations: this.encryption.kdfIterations,
						allowSensitiveBucket: this.encryption.allowSensitiveBucket
					}
				)
				this._searchIndex.setDecryptedRowResolver((row) => this.getDecryptedRow(row))
			}
		} else {
			this._searchIndex = undefined
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.clearDecryptedCache()
		this.encryption = encryption
		this._initSearchIndex()
		this._warmupKeyAsync()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this._searchIndex = undefined
		this.clearDecryptedCache()
	}

	protected _getApiUrl(): string | undefined {
		return undefined
	}

	private _extractPlainFields(row: any, fields?: string[]): Record<string, any> {
		const plainFields: Record<string, any> = {}
		if (!row || typeof row !== 'object') return plainFields
		const targetFields = fields && fields.length > 0 ? fields : Object.keys(row)
		for (const f of targetFields) {
			if (row[f] !== undefined) {
				plainFields[f] = row[f]
			}
		}
		return plainFields
	}

	private async _indexEncryptedRows(encryptedRows: TRow[], plainRows: any[]): Promise<void> {
		if (!this._searchIndex) return
		await Promise.all(encryptedRows.map((encRow, idx) => {
			const plainFields = this._extractPlainFields(plainRows[idx], this.encryption?.fields)
			return this._searchIndex!.indexRow(encRow, plainFields)
		}))
	}

	protected async encryptRows(rows: TRow[]): Promise<TRow[]> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			return rows
		}
		const plainRows = this._searchIndex
			? rows.map(r => this._extractPlainFields(r, this.encryption?.fields))
			: []
		const encryptedRows = await encryptRows(rows, this.encryption, this._getApiUrl(), this.idKey)
		// encryptRows preserves 1-to-1 input array ordering; index i in encryptedRows corresponds to rows[i]
		if (this._searchIndex) {
			await this._indexEncryptedRows(encryptedRows, plainRows)
		}
		return encryptedRows
	}

	protected async encryptRowsChunked(rows: TRow[], options?: ISetDataChunkedOptions): Promise<TRow[]> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			options?.onProgress?.({ processed: rows ? rows.length : 0, total: rows ? rows.length : 0, percent: 100 })
			return rows
		}

		const indexChunk = this._searchIndex
			? async (chunkPlain: TRow[], chunkEncrypted: TRow[]) => {
				await this._indexEncryptedRows(chunkEncrypted, chunkPlain)
			}
			: undefined

		return await encryptRowsChunked(rows, this.encryption!, options, this._getApiUrl(), this.idKey, indexChunk)
	}

	/**
	 * Indexes pre-encrypted rows by performing a transient in-memory decryption pass
	 * on search fields to populate CSearchIndex without mutating underlying encrypted records in allData.
	 */
	async indexPreEncryptedRows(rows: TRow[], options?: { chunkSize?: number; isStale?: () => boolean }): Promise<void> {
		if (!this.isEncryptionEnabled || !this._searchIndex || !rows || rows.length === 0) {
			return
		}
		const cipher = getCipherProvider(this.encryption)
		if (!cipher) return

		const ctx = buildEncryptionContext(this.encryption, this._getApiUrl(), this.idKey)
		try {
			await this._forEachChunk(rows, options, async (chunk) => {
				const decResult = await cipher.decrypt(chunk, ctx)
				if (options?.isStale?.()) return
				const decryptedRows = Array.isArray(decResult) ? decResult : [decResult]
				await this._indexEncryptedRows(chunk, decryptedRows)
			})
		} catch (err) {
			console.warn('[Katlux Providers] indexPreEncryptedRows: Decryption failed during search index build', err)
		}
	}

	async decryptRows(rows: TRow[]): Promise<{ rows: TRow[]; decrypted: boolean }> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			return { rows, decrypted: false }
		}
		return await decryptPageRows(rows, this.encryption, this._getApiUrl(), this.idKey)
	}

	abstract setData(data: TRow[]): Promise<void> | void

	async setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void> {
		const ret = this.setData(data)
		if (ret instanceof Promise) await ret
		options?.onProgress?.({
			processed: data ? data.length : 0,
			total: data ? data.length : 0,
			percent: 100
		})
	}
}
