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

export const DEFAULT_DECRYPTED_CACHE_SIZE = 5000

export abstract class AEncryptedClientProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	encryption?: IProviderEncryptionOptions
	protected _searchIndex?: CSearchIndex
	protected _decryptedRefCache: WeakMap<object, TRow> = new WeakMap()
	protected _idToEncryptedRef: Map<string | number, object> = new Map()
	protected _decryptedCache: Map<string | number, TRow> = this._createDecryptedCache(DEFAULT_DECRYPTED_CACHE_SIZE)
	protected _transientDecryptedRefMap?: Map<object, TRow>
	protected _transientDecryptedIdMap?: Map<string | number, TRow>

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
			const resolvedSize = this._resolveDecryptedCacheSize(options.encryption)
			if (resolvedSize !== DEFAULT_DECRYPTED_CACHE_SIZE) {
				this._decryptedCache = this._createDecryptedCache(resolvedSize)
			}
			this._initSearchIndex()
			this._warmupKeyAsync()
		}
	}

	protected _resolveDecryptedCacheSize(encryption?: IProviderEncryptionOptions): number {
		const configured = encryption?.maxDecryptedCacheSize
		if (typeof configured === 'number' && Number.isFinite(configured) && configured >= 1) {
			return Math.floor(configured)
		}
		return DEFAULT_DECRYPTED_CACHE_SIZE
	}

	protected _createDecryptedCache(maxSize: number): CLruMap<string | number, TRow> {
		return new CLruMap(maxSize, (evictedId) => {
			const ref = this._idToEncryptedRef.get(evictedId)
			if (ref) {
				this._decryptedRefCache.delete(ref)
				this._idToEncryptedRef.delete(evictedId)
			}
		})
	}

	protected get _decryptedCacheMaxSize(): number {
		const cache = this._decryptedCache as CLruMap<string | number, TRow>
		return typeof cache.maxSize === 'number' ? cache.maxSize : DEFAULT_DECRYPTED_CACHE_SIZE
	}

	protected _withTransientDecryptedMap<T>(
		refMap: Map<object, TRow> | undefined,
		idMap: Map<string | number, TRow> | undefined,
		fn: () => T
	): T {
		const prevRef = this._transientDecryptedRefMap
		const prevId = this._transientDecryptedIdMap
		this._transientDecryptedRefMap = refMap
		this._transientDecryptedIdMap = idMap
		try {
			return fn()
		} finally {
			this._transientDecryptedRefMap = prevRef
			this._transientDecryptedIdMap = prevId
		}
	}

	/**
	 * Streams items in bounded chunks, decrypting only cache misses on the fly so datasets larger than
	 * `_decryptedCacheMaxSize` never silently drop rows or corrupt sort order while keeping cache size bounded.
	 */
	protected async _decryptRowsOnDemandInChunks<TItem>(
		items: TItem[],
		extractRow: (item: TItem) => TRow | undefined,
		onChunk: (chunk: TItem[], decryptedByRow: Map<object, TRow>) => void,
		options?: {
			chunkSize?: number
			populateCacheIfFits?: boolean
			totalItemCount?: number
			lookupExisting?: (item: TItem, row: TRow) => TRow | undefined
			onDecrypted?: (item: TItem, decrypted: TRow) => void
		}
	): Promise<void> {
		if (!items || items.length === 0) return
		const chunkSize = Math.max(1, options?.chunkSize ?? 500)
		const totalCount = options?.totalItemCount ?? items.length
		const canCache = Boolean(
			options?.populateCacheIfFits &&
			this.encryption?.decryptedCache &&
			totalCount <= this._decryptedCacheMaxSize
		)
		const idKey = this.idKey || 'id'

		for (let offset = 0; offset < items.length; offset += chunkSize) {
			const chunk = items.slice(offset, offset + chunkSize)
			const chunkRefMap = new Map<object, TRow>()
			const chunkIdMap = new Map<string | number, TRow>()
			const uncachedItems: TItem[] = []
			const uncachedRows: TRow[] = []

			for (let i = 0; i < chunk.length; i++) {
				const item = chunk[i]
				const row = extractRow(item)
				if (row === undefined || row === null || typeof row !== 'object') continue
				const existing = options?.lookupExisting
					? options.lookupExisting(item, row)
					: this.getDecryptedRow(row)
				if (existing !== undefined && !this._containsEncryptedPayload(existing)) {
					chunkRefMap.set(row, existing)
					const rowRec = row as Record<string, unknown>
					const id = rowRec[idKey] ?? rowRec.id ?? rowRec._id
					if (typeof id === 'string' || typeof id === 'number') chunkIdMap.set(id, existing)
				} else {
					uncachedItems.push(item)
					uncachedRows.push(row)
				}
			}

			if (uncachedRows.length > 0) {
				const { rows: decrypted, decrypted: success } = await this.decryptRows(uncachedRows)
				if (success && decrypted) {
					for (let j = 0; j < uncachedRows.length; j++) {
						const dec = decrypted[j]
						if (dec && !this._containsEncryptedPayload(dec)) {
							const origRow = uncachedRows[j] as unknown as object
							chunkRefMap.set(origRow, dec)
							const origRec = origRow as Record<string, unknown>
							const id = origRec[idKey] ?? origRec.id ?? origRec._id
							if (typeof id === 'string' || typeof id === 'number') chunkIdMap.set(id, dec)
							if (canCache) {
								this.cacheDecryptedRow(origRow, dec)
							}
							options?.onDecrypted?.(uncachedItems[j], dec)
						}
					}
				}
			}

			this._withTransientDecryptedMap(chunkRefMap, chunkIdMap, () => {
				onChunk(chunk, chunkRefMap)
			})

			if (offset + chunkSize < items.length) {
				await new Promise<void>(resolve => setTimeout(resolve, 0))
			}
		}
	}

	/**
	 * Builds a temporary map of row reference -> projected plaintext sort field values using chunked
	 * on-the-fly decryption so sorting remains exact across datasets exceeding `_decryptedCacheMaxSize`.
	 */
	protected async _buildEncryptedSortKeyMap<TItem>(
		items: TItem[],
		extractRow: (item: TItem) => TRow | undefined,
		fields: string[],
		lookupExisting?: (item: TItem, row: TRow) => TRow | undefined
	): Promise<Map<object, Record<string, unknown>>> {
		const sortKeyMap = new Map<object, Record<string, unknown>>()
		if (!items || items.length === 0 || fields.length === 0) return sortKeyMap

		await this._decryptRowsOnDemandInChunks(
			items,
			extractRow,
			(chunk, decryptedByRow) => {
				for (let i = 0; i < chunk.length; i++) {
					const row = extractRow(chunk[i])
					if (row === undefined || row === null || typeof row !== 'object') continue
					const dec = decryptedByRow.get(row as unknown as object)
					if (!dec) continue
					const decRec = dec as Record<string, unknown>
					const projected: Record<string, unknown> = {}
					for (let f = 0; f < fields.length; f++) {
						const field = fields[f]
						projected[field] = decRec[field]
					}
					sortKeyMap.set(row as unknown as object, projected)
				}
			},
			{
				populateCacheIfFits: true,
				totalItemCount: items.length,
				lookupExisting
			}
		)

		return sortKeyMap
	}

	/**
	 * Resolves decrypted rows for an output slice without losing entries to LRU eviction when
	 * `slice.length` exceeds `_decryptedCacheMaxSize` (e.g. `pageSize <= 0`).
	 */
	protected async _resolveDecryptedRowsForSlice(slice: TRow[]): Promise<TRow[]> {
		if (!slice || slice.length === 0) return []
		const resolved: TRow[] = new Array(slice.length)
		const uncachedIndices: number[] = []
		const uncachedRows: TRow[] = []

		for (let i = 0; i < slice.length; i++) {
			const row = slice[i]
			if (row === undefined || row === null) {
				resolved[i] = row
				continue
			}
			const cached = this.getDecryptedRow(row)
			if (cached !== undefined) {
				resolved[i] = cached
			} else {
				resolved[i] = row
				uncachedIndices.push(i)
				uncachedRows.push(row)
			}
		}

		if (uncachedRows.length > 0) {
			const chunkSize = 500
			for (let offset = 0; offset < uncachedRows.length; offset += chunkSize) {
				const chunkRows = uncachedRows.slice(offset, offset + chunkSize)
				const { rows: newlyDecrypted, decrypted } = await this.decryptRows(chunkRows)
				if (decrypted && newlyDecrypted) {
					for (let j = 0; j < chunkRows.length; j++) {
						const dec = newlyDecrypted[j]
						if (dec !== undefined) {
							resolved[uncachedIndices[offset + j]] = dec
							this.cacheDecryptedRow(chunkRows[j], dec)
						}
					}
				}
			}
		}

		return resolved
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

	protected _containsEncryptedPayload(row: unknown): boolean {
		if (!row || typeof row !== 'object') return false
		const rowRec = row as Record<string, unknown>
		if (rowRec.__encrypted === true) return true
		const fields = this.encryption?.fields
		if (fields && fields.length > 0) {
			return fields.some(f => {
				const val = rowRec[f]
				return val !== null && typeof val === 'object' && (val as { __encrypted?: unknown }).__encrypted === true
			})
		}
		return false
	}

	getDecryptedRow(rowOrId: unknown): TRow | undefined {
		if (rowOrId === undefined || rowOrId === null) return undefined
		if (typeof rowOrId === 'object') {
			const transient = this._transientDecryptedRefMap?.get(rowOrId)
			if (transient && !this._containsEncryptedPayload(transient)) return transient
			const ref = this._decryptedRefCache.get(rowOrId)
			if (ref && !this._containsEncryptedPayload(ref)) return ref
			const rowRec = rowOrId as Record<string, unknown>
			const id = rowRec[this.idKey] ?? rowRec.id ?? rowRec._id
			if (typeof id === 'string' || typeof id === 'number') {
				const transientById = this._transientDecryptedIdMap?.get(id)
				if (transientById && !this._containsEncryptedPayload(transientById)) return transientById
				if (this._decryptedCache.has(id)) {
					const cached = this._decryptedCache.get(id)
					if (cached && !this._containsEncryptedPayload(cached)) return cached
				}
			}
			return undefined
		}
		if (typeof rowOrId === 'string' || typeof rowOrId === 'number') {
			const transientById = this._transientDecryptedIdMap?.get(rowOrId)
			if (transientById && !this._containsEncryptedPayload(transientById)) return transientById
			if (this._decryptedCache.has(rowOrId)) {
				const cached = this._decryptedCache.get(rowOrId)
				if (cached && !this._containsEncryptedPayload(cached)) return cached
			}
		}
		return undefined
	}

	cacheDecryptedRow(rowOrId: unknown, decryptedRow: TRow): void {
		if (this._containsEncryptedPayload(decryptedRow)) return
		if (rowOrId && typeof rowOrId === 'object') {
			this._decryptedRefCache.set(rowOrId, decryptedRow)
			const rowRec = rowOrId as Record<string, unknown>
			const id = rowRec[this.idKey] ?? rowRec.id ?? rowRec._id
			if (typeof id === 'string' || typeof id === 'number') {
				this._idToEncryptedRef.set(id, rowOrId)
				this._decryptedCache.set(id, decryptedRow)
			}
		} else if (typeof rowOrId === 'string' || typeof rowOrId === 'number') {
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
	invalidateDecryptedRow(rowOrId: unknown): void {
		if (rowOrId === undefined || rowOrId === null) {
			return
		}
		if (typeof rowOrId === 'object') {
			this._decryptedRefCache.delete(rowOrId)
			const idKey = this.idKey || 'id'
			const rowRec = rowOrId as Record<string, unknown>
			const rowId = rowRec[idKey] ?? rowRec.id ?? rowRec._id
			this._deleteCacheIdVariants(this._decryptedCache, rowId)
			if (typeof rowId === 'string' || typeof rowId === 'number') {
				this._idToEncryptedRef.delete(rowId)
			}
			return
		}
		if (typeof rowOrId === 'string' || typeof rowOrId === 'number') {
			const ref = this._idToEncryptedRef.get(rowOrId)
			if (ref) {
				this._decryptedRefCache.delete(ref)
				this._idToEncryptedRef.delete(rowOrId)
			}
			this._deleteCacheIdVariants(this._decryptedCache, rowOrId)
		}
	}

	/**
	 * Evicts a single row or row ID from both `_decryptedCache` and `_decryptedRefCache`.
	 */
	evictDecryptedRow(rowOrId: unknown): void {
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
			return sampleRows.some(r => isEncryptedPayload((r as Record<string, unknown> | null | undefined)?.[field]))
		}
		return false
	}

	warnIfEncryptedFilterWithoutSupport(filter: IDataFilter | null | undefined, sampleRows?: TRow[]): void {
		if (!this.isEncryptionEnabled || !filter || filter.active === false) return
		const filterFields = extractFilterFieldNames(filter)
		const hasDecryptedCache = Boolean(this.encryption?.decryptedCache)
		const hasBlindIndex = Boolean(this.searchIndex)
		const rangeBuckets = this.encryption?.rangeBuckets || this.encryption?.shadowBuckets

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

		const rangeBuckets = encryption.rangeBuckets || encryption.shadowBuckets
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

	private _extractConfiguredFieldNames(
		fieldSpec?: string[] | Record<string, unknown>
	): string[] {
		if (!fieldSpec) return []
		if (Array.isArray(fieldSpec)) {
			return fieldSpec.filter((f): f is string => typeof f === 'string' && f.length > 0)
		}
		if (typeof fieldSpec === 'object') {
			return Object.keys(fieldSpec).filter(f => f.length > 0)
		}
		return []
	}

	private _extractKeyFromFieldMap(
		fieldSpec?: string[] | Record<string, unknown>
	): TKeyProvider | undefined {
		if (!fieldSpec || Array.isArray(fieldSpec) || typeof fieldSpec !== 'object') return undefined
		for (const entry of Object.values(fieldSpec)) {
			if (!entry || typeof entry !== 'object') continue
			const cfg = entry as {
				keyring?: { activeKid?: string; keys?: Record<string, { key?: TKeyProvider }> }
				activeKid?: string
				keys?: Record<string, { key?: TKeyProvider }>
			}
			const keyring = cfg.keyring ?? cfg
			if (keyring?.activeKid && keyring.keys?.[keyring.activeKid]?.key) {
				return keyring.keys[keyring.activeKid].key
			}
			if (keyring?.keys) {
				const firstKey = Object.values(keyring.keys).find(k => k?.key)?.key
				if (firstKey) return firstKey
			}
		}
		return undefined
	}

	protected _initSearchIndex(): void {
		if (this.encryption?.key && this.encryption?.hmacKey && areKeysIdentical(this.encryption.key, this.encryption.hmacKey)) {
			throw new Error('[AEncryptedClientProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		const rangeBuckets = this.encryption?.rangeBuckets || this.encryption?.shadowBuckets
		const allowHmacSearch = this.encryption?.searchIndex !== false
		const blindIndexFields = allowHmacSearch
			? this._extractConfiguredFieldNames(this.encryption?.blindIndexFields)
			: []
		const trigramFields = allowHmacSearch
			? this._extractConfiguredFieldNames(this.encryption?.trigramFields)
			: []
		const hasExplicitHmacFields = blindIndexFields.length > 0 || trigramFields.length > 0
		const hasRangeBuckets = Boolean(rangeBuckets && Object.keys(rangeBuckets).length > 0)

		if (this.encryption?.enabled) {
			const derivedMapKey =
				this._extractKeyFromFieldMap(this.encryption.blindIndexFields) ??
				this._extractKeyFromFieldMap(this.encryption.trigramFields)
			const effectiveHmacKey = this.encryption.hmacKey ?? derivedMapKey

			if ((this.encryption.searchIndex === true || hasExplicitHmacFields) && !effectiveHmacKey) {
				throw new Error('[AEncryptedClientProvider] ERR_BIDX_MISSING_HMAC_KEY: searchIndex requires a dedicated hmacKey to be configured.')
			}

			if (hasExplicitHmacFields || hasRangeBuckets) {
				const keyMaterial = effectiveHmacKey || 'shadow-range-bucket-placeholder-key'
				if (keyMaterial && !(typeof keyMaterial === 'object' && keyMaterial !== null && 'publicKey' in keyMaterial)) {
					this._searchIndex = new CSearchIndex(
						keyMaterial as TKeyProvider,
						[],
						{
							minSearchLength: this.encryption.minSearchLength ?? 3,
							blindIndexFields,
							trigramFields,
							rangeBuckets,
							idKey: this.idKey,
							allowLegacyUnscopedTokens: this.encryption.allowLegacyUnscopedTokens ?? false,
							allowUntaggedLegacyTokens: this.encryption.allowUntaggedLegacyTokens ?? false,
							locale: this.encryption.locale,
							asciiFold: this.encryption.asciiFold,
							normalizer: this.encryption.normalizer,
							normalizerId: this.encryption.normalizerId,
							version: this.encryption.tokenVersion,
							versionTag: this.encryption.versionTag,
							...(Object.prototype.hasOwnProperty.call(this.encryption, 'expectedTokenScheme') && this.encryption.expectedTokenScheme !== undefined
								? { expectedTokenScheme: this.encryption.expectedTokenScheme }
								: {}),
							...(Object.prototype.hasOwnProperty.call(this.encryption, 'persistedTokenScheme') && this.encryption.persistedTokenScheme !== undefined
								? { persistedTokenScheme: this.encryption.persistedTokenScheme }
								: {}),
							kdfIterations: this.encryption.kdfIterations,
							maxAllowedIterations: this.encryption.maxAllowedIterations,
							allowSensitiveBucket: this.encryption.allowSensitiveBucket,
							rangeBucketPolicy: this.encryption.rangeBucketPolicy
						}
					)
					this._searchIndex.setDecryptedRowResolver((row) => this.getDecryptedRow(row))
					return
				}
			}
		}
		this._searchIndex = undefined
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
			this._searchIndex?.dispose()
		}
		this.clearDecryptedCache()
		this.encryption = encryption
		const resolvedSize = this._resolveDecryptedCacheSize(encryption)
		if (resolvedSize !== this._decryptedCacheMaxSize) {
			this._decryptedCache = this._createDecryptedCache(resolvedSize)
		}
		this._initSearchIndex()
		this._warmupKeyAsync()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this._searchIndex?.dispose()
		this.encryption = undefined
		this._searchIndex = undefined
		this.clearDecryptedCache()
	}

	protected _getApiUrl(): string | undefined {
		return undefined
	}

	private _extractPlainFields(row: unknown, fields?: string[]): Record<string, unknown> {
		const plainFields: Record<string, unknown> = {}
		if (!row || typeof row !== 'object') return plainFields
		const rec = row as Record<string, unknown>
		const targetFields = fields && fields.length > 0 ? fields : Object.keys(rec)
		for (const f of targetFields) {
			if (rec[f] !== undefined) {
				plainFields[f] = rec[f]
			}
		}
		return plainFields
	}

	private async _indexEncryptedRows(
		encryptedRows: TRow[],
		plainRows: unknown[],
		options?: { chunkSize?: number; yieldStrategy?: 'microtask' | 'timeout' }
	): Promise<void> {
		if (!this._searchIndex || !encryptedRows || encryptedRows.length === 0) return
		const indexedFields = Array.from(this._searchIndex.indexedFields)
		if (indexedFields.length === 0) return

		const chunkSize = options?.chunkSize && options.chunkSize > 0 ? Math.floor(options.chunkSize) : 100
		const yieldFn = options?.yieldStrategy === 'microtask'
			? () => new Promise<void>(resolve => queueMicrotask(resolve))
			: () => new Promise<void>(resolve => setTimeout(resolve, 0))

		for (let offset = 0; offset < encryptedRows.length; offset += chunkSize) {
			const end = Math.min(offset + chunkSize, encryptedRows.length)
			const batch: Promise<void>[] = new Array(end - offset)
			for (let i = offset; i < end; i++) {
				const plainFields = this._extractPlainFields(plainRows[i], indexedFields)
				batch[i - offset] = this._searchIndex.indexRow(encryptedRows[i], plainFields)
			}
			await Promise.all(batch)
			if (end < encryptedRows.length) {
				await yieldFn()
			}
		}
	}

	protected async encryptRows(rows: TRow[]): Promise<TRow[]> {
		if (!this.isEncryptionEnabled || !rows || rows.length === 0) {
			return rows
		}
		const indexedFields = this._searchIndex ? Array.from(this._searchIndex.indexedFields) : []
		const plainRows = this._searchIndex && indexedFields.length > 0
			? rows.map(r => this._extractPlainFields(r, indexedFields))
			: []
		const encryptedRows = await encryptRows(rows, this.encryption, this._getApiUrl(), this.idKey)
		// encryptRows preserves 1-to-1 input array ordering; index i in encryptedRows corresponds to rows[i]
		if (this._searchIndex && indexedFields.length > 0) {
			await this._indexEncryptedRows(encryptedRows, plainRows)
			this._searchIndex.validateBucketOccupancy()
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
				await this._indexEncryptedRows(chunkEncrypted, chunkPlain, {
					chunkSize: options?.chunkSize ? Math.min(options.chunkSize, 100) : 100,
					yieldStrategy: options?.yieldStrategy
				})
			}
			: undefined

		const encryptedRows = await encryptRowsChunked(rows, this.encryption!, options, this._getApiUrl(), this.idKey, indexChunk)
		if (this._searchIndex) {
			this._searchIndex.validateBucketOccupancy()
		}
		return encryptedRows
	}

	/**
	 * Indexes pre-encrypted rows by performing a transient in-memory decryption pass
	 * on search fields to populate CSearchIndex without mutating underlying encrypted records in allData.
	 */
	async indexPreEncryptedRows(rows: TRow[], options?: { chunkSize?: number; isStale?: () => boolean }): Promise<void> {
		if (!this.isEncryptionEnabled || !this._searchIndex || !rows || rows.length === 0) {
			return
		}
		const isServer = typeof window === 'undefined'
		if (isServer && this.encryption?.decryptOnSSR !== true) {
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
			if (!options?.isStale?.()) {
				this._searchIndex.validateBucketOccupancy()
			}
		} catch (err) {
			if (
				err instanceof Error &&
				(err.message.includes('ERR_BUCKET_STEP_TOO_NARROW') || err.message.includes('ERR_BUCKET_OCCUPANCY_TOO_LOW'))
			) {
				throw err
			}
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
