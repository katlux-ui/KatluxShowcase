import { AEncryptedClientProvider } from './AEncryptedClientProvider'
import type {
	TDataRow,
	IDataProviderOptions,
	IProviderEncryptionOptions,
	IDataFilter,
	IDataSort,
	IBatchProgress,
	IBatchLoadedEvent,
	IDataProviderState,
	IDataProviderSetStateOptions,
	TRangeBucketConfig
} from '../types'
import type { ISetDataChunkedOptions } from './encryptionHelpers'
import { filterData, evaluateFilter, extractFilterFieldNames } from '../utils/filterLogic'
import type { INormalizeOptions } from '../utils/normalization'
import { sortData } from '../utils/sortLogic'
import {
	prepareIncomingEncryptedRows,
	resolveEncryptedSortValue,
	verifyEncryptedFilterCandidates,
	type IProviderEncryptionHost
} from './dataProviderHelpers/encryptionBatchHelpers'
import {
	areAllBatchesLoaded,
	computeBatchProgress,
	computeMissingBatchNumbers,
	emitBatchLoaded,
	hasEncryptedRowFilterField,
	hasUnindexedEncryptedFilter,
	resolveNormalizeOptions,
	slicePageRows
} from './dataProviderHelpers/paginationBatchHelpers'

export class CFlatClientDataProvider<TRow = TDataRow> extends AEncryptedClientProvider<TRow> {
	private _allData: TRow[] = []
	filteredData: TRow[] = []

	protected _rowMap: TRow[] = []
	protected _filterDirty: boolean = true
	protected _sortDirty: boolean = true
	protected _activeFilterEvaluator: ((row: TRow) => boolean) | null = null
	protected _expectedRowCount?: number
	protected _isSparse: boolean = false

	batchSize: number | false = false
	batchLoad: 'initially' | 'onDemand' = 'initially'
	onDemandFilterPolicy: 'ingestAll' | 'warnOnly' = 'ingestAll'
	maxCachedBatches?: number
	onBatchLoaded?: (batch: IBatchLoadedEvent<TRow>) => void
	loadedBatches: Set<number> = new Set<number>()
	protected _rawSourceData?: TRow[]

	protected _isBatchLoading: boolean = false
	get isBatchLoading(): boolean {
		return this._isBatchLoading
	}
	set isBatchLoading(val: boolean) {
		if (this._isBatchLoading !== val) {
			this._isBatchLoading = val
			this._pendingChangedKeys.add('isBatchLoading')
			this.notify()
		}
	}

	protected _batchProgress?: IBatchProgress
	get batchProgress(): IBatchProgress | undefined {
		return this._batchProgress
	}
	set batchProgress(val: IBatchProgress | undefined) {
		this._batchProgress = val
		this._pendingChangedKeys.add('batchProgress')
		this.notify()
	}

	protected _batchGeneration: number = 0
	protected _inFlightLoad?: Promise<void>

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.batchSize !== undefined) this.batchSize = options.batchSize
		if (options?.batchLoad) this.batchLoad = options.batchLoad
		if (options?.onDemandFilterPolicy) this.onDemandFilterPolicy = options.onDemandFilterPolicy
		if (options?.maxCachedBatches !== undefined) this.maxCachedBatches = options.maxCachedBatches
		if (options?.onBatchLoaded) this.onBatchLoaded = options.onBatchLoaded
	}

	/**
	 * Evicts oldest loaded batches when maxCachedBatches is configured and exceeded,
	 * clearing their slots in _allData so they can be re-fetched on demand.
	 */
	protected _evictOldestBatchesIfNeeded(activeBatch?: number): void {
		if (this.maxCachedBatches === undefined || this.maxCachedBatches <= 0) return
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		let didEvict = false
		while (this.loadedBatches.size > this.maxCachedBatches) {
			let evicted: number | undefined
			for (const b of this.loadedBatches) {
				if (b !== activeBatch) {
					evicted = b
					break
				}
			}
			if (evicted === undefined) break
			this.loadedBatches.delete(evicted)
			const start = (evicted - 1) * this.batchSize
			const end = Math.min(evicted * this.batchSize, this._allData.length)
			for (let i = start; i < end; i++) {
				if (this._allData[i] !== undefined) {
					this.invalidateDecryptedRow(this._allData[i])
				}
				this._allData[i] = undefined as unknown as TRow
			}
			this._isSparse = true
			didEvict = true
		}
		if (didEvict) {
			while (this._allData.length > 0 && this._allData[this._allData.length - 1] === undefined) {
				this._allData.pop()
			}
			this._filterDirty = true
			this._sortDirty = true
		}
	}

	protected _assignAllData(data: TRow[], preserveDecryptedCache: boolean = false): void {
		this._allData = Array.isArray(data) ? data : []
		this._filterDirty = true
		this._sortDirty = true
		if (!preserveDecryptedCache) {
			this.clearDecryptedCache()
		}
	}

	get allData(): TRow[] {
		return this._allData
	}

	set allData(data: TRow[]) {
		this._assignAllData(data, false)
	}

	get rowMap(): readonly TRow[] {
		return this._rowMap
	}

	override setData(data: TRow[]): Promise<void> | void {
		if (typeof this.batchSize === 'number' && this.batchSize > 0 && Array.isArray(data) && data.length > this.batchSize) {
			return this._setDataBatched(data)
		}
		this._batchGeneration++
		this.isBatchLoading = false
		this._expectedRowCount = undefined
		this._rawSourceData = undefined
		this.loadedBatches.clear()
		this._isSparse = false
		this.clearDecryptedCache()
		if (!this.isEncryptionEnabled) {
			this.allData = Array.isArray(data) ? data : []
			this.loadPageData()
			return
		}
		return this._setDataEncrypted(data)
	}

	protected async _setDataBatched(data: TRow[]): Promise<void> {
		const batchGen = ++this._batchGeneration
		const batchSize = this.batchSize as number
		const total = data.length
		this._expectedRowCount = total
		this.rowCount = total
		this._rawSourceData = data
		this.loadedBatches.clear()
		this.loadedBatches.add(1)
		this._isSparse = false
		this.clearDecryptedCache()

		const batch1 = data.slice(0, batchSize)
		if (this.isEncryptionEnabled) {
			const firstRes = await prepareIncomingEncryptedRows(this._getEncryptionHost(), batch1, { populateCache: true })
			this._assignAllData(firstRes.rows, !firstRes.preEncrypted)
		} else {
			this._assignAllData(batch1, false)
		}
		this.isBatchLoading = this.batchLoad !== 'onDemand' && total > batchSize
		this.batchProgress = computeBatchProgress(batch1.length, total, true)
		emitBatchLoaded(this.onBatchLoaded, { pageNumber: 1, rows: batch1, totalLoaded: batch1.length, rowCount: total })
		const pageLoadRes = this.loadPageData()
		if (pageLoadRes instanceof Promise) await pageLoadRes

		if (this.batchLoad === 'onDemand' || this.allData.length >= total) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: Math.round((this.allData.length / total) * 100) }
			this.notify()
			return
		}

		this.isBatchLoading = true
		this.batchProgress = computeBatchProgress(this.allData.length, total, true)
		this.notify()

		let pageNum = 2
		for (let i = batchSize; i < total; i += batchSize) {
			await new Promise(resolve => setTimeout(resolve, 0))
			if (batchGen !== this._batchGeneration) return

			const nextChunk = data.slice(i, i + batchSize)
			const processedRes = await prepareIncomingEncryptedRows(this._getEncryptionHost(), nextChunk, { populateCache: true })
			if (processedRes.rows.length > 0) {
				this._assignAllData(this.allData.concat(processedRes.rows), true)
			} else {
				this._filterDirty = true
				this._sortDirty = true
			}
			this.loadedBatches.add(pageNum)
			this._evictOldestBatchesIfNeeded(pageNum)
			if (!(this.pageSize > 0 && (this.pageData?.length ?? 0) >= this.pageSize)) {
				await this.loadPageData()
			}

			const loadedCount = this._countDefinedRows()
			emitBatchLoaded(this.onBatchLoaded, { pageNumber: pageNum, rows: nextChunk, totalLoaded: loadedCount, rowCount: total })
			this.batchProgress = computeBatchProgress(loadedCount, total)
			this.notify()
			pageNum++
		}

		if (batchGen === this._batchGeneration) {
			if (this._filterDirty || this._sortDirty) {
				await this.loadPageData()
				if (batchGen !== this._batchGeneration) return
			}
			this.isBatchLoading = false
			this.batchProgress = { loaded: this._countDefinedRows(), total, percent: 100 }
			this.notify()
		}
	}

	/** Adapts protected encryption/cache hooks for stateless batch helpers without exposing protected methods publicly. */
	protected _getEncryptionHost(): IProviderEncryptionHost<TRow> {
		return {
			isEncryptionEnabled: this.isEncryptionEnabled,
			encryption: this.encryption,
			searchIndex: this.searchIndex,
			idKey: this.idKey,
			encryptRows: (rows) => this.encryptRows(rows),
			encryptRowsChunked: (rows, options) => this.encryptRowsChunked(rows, options),
			indexPreEncryptedRows: (rows, options) => this.indexPreEncryptedRows(rows, options),
			populateDecryptedCache: (rows, options) => this.populateDecryptedCache(rows, options),
			cacheDecryptedRow: (enc, dec) => this.cacheDecryptedRow(enc, dec),
			getDecryptedRow: (rowOrId) => this.getDecryptedRow(rowOrId),
			decryptRows: (rows) => this.decryptRows(rows),
			invalidateDecryptedRow: (rowOrId) => this.invalidateDecryptedRow(rowOrId)
		}
	}

	protected async _setDataEncrypted(data: TRow[]): Promise<void> {
		this.loading = true
		this._expectedRowCount = undefined
		this._isSparse = false
		this.clearDecryptedCache()
		try {
			const rows = Array.isArray(data) ? data : []
			const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), rows, { populateCache: true })
			this._assignAllData(res.rows, !res.preEncrypted && this.isEncryptionEnabled)
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CFlatClientDataProvider encryption error', err)
		} finally {
			this.loading = false
		}
	}

	override async setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void> {
		if (!this.isEncryptionEnabled) {
			const ret = this.setData(data)
			if (ret instanceof Promise) await ret
			options?.onProgress?.({ processed: data.length, total: data.length, percent: 100 })
			return
		}
		this.loading = true
		this._batchGeneration++
		this.isBatchLoading = false
		this._expectedRowCount = undefined
		this._rawSourceData = undefined
		this.loadedBatches.clear()
		this._isSparse = false
		this.clearDecryptedCache()
		try {
			const rows = Array.isArray(data) ? data : []
			const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), rows, { populateCache: true, chunkedOptions: options })
			this._assignAllData(res.rows, !res.preEncrypted && this.isEncryptionEnabled)
			if (res.preEncrypted) {
				options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
			}
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CFlatClientDataProvider setDataChunked error', err)
		} finally {
			this.loading = false
		}
	}

	protected override onFilterUpdated(): void {
		this._filterDirty = true
		this._sortDirty = true
	}

	protected override onSortUpdated(): void {
		this._sortDirty = true
	}

	override setFilter(filter: IDataFilter | null, immediate: boolean = false): void | Promise<void> {
		this._filterDirty = true
		this._sortDirty = true
		return super.setFilter(filter, immediate)
	}

	override setSortList(sortList: IDataSort[], immediate: boolean = false): void | Promise<void> {
		this._sortDirty = true
		return super.setSortList(sortList, immediate)
	}

	override setEncryption(encryption?: IProviderEncryptionOptions): void {
		super.setEncryption(encryption)
		this._activeFilterEvaluator = null
		this._filterDirty = true
		this._sortDirty = true
	}

	override clearEncryption(): void {
		super.clearEncryption()
		this._activeFilterEvaluator = null
		this._filterDirty = true
		this._sortDirty = true
	}

	/**
	 * Explicitly rebuilds the reference map array if row properties inside allData were mutated in-place.
	 */
	updateMap(): void {
		this._filterDirty = true
		this._sortDirty = true
		this.loadPageData()
	}

	async refreshData(_options?: { disableCache?: boolean }): Promise<void> {
		this.clearDecryptedCache()
		this._filterDirty = true
		this._sortDirty = true
		await this.loadPageData()
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.refreshData({ disableCache: hardRefresh })
	}

	override async fetchAll(): Promise<TRow[]> {
		return this.allData
	}

	protected _getNormalizeOptions(): INormalizeOptions | undefined {
		return resolveNormalizeOptions(this.searchIndex, this.encryption, this.locale, this._options?.locale)
	}

	protected _countDefinedRows(): number {
		if (!this._isSparse) return this.allData.length
		let count = 0
		for (let i = 0; i < this.allData.length; i++) {
			if (this.allData[i] !== undefined) count++
		}
		return count
	}

	protected _resolveSortValue(
		row: TRow,
		field: string,
		rangeBuckets: Record<string, TRangeBucketConfig> | undefined,
		sortKeyMap?: Map<object, Record<string, unknown>>
	): unknown {
		if (sortKeyMap && row && typeof row === 'object') {
			const precomputed = sortKeyMap.get(row as unknown as object)
			if (precomputed && field in precomputed) {
				return precomputed[field]
			}
		}
		return resolveEncryptedSortValue(row, field, rangeBuckets, this.encryption, (r) => this.getDecryptedRow(r), this.searchIndex)
	}

	protected _buildSortedRowMap(sortKeyMap?: Map<object, Record<string, unknown>>): TRow[] {
		if (this.sortList.length > 0) {
			const encryption = this.encryption
			const rangeBuckets = encryption?.rangeBuckets || encryption?.shadowBuckets
			const locale = this.locale ?? this._options?.locale ?? encryption?.locale
			return sortData<TRow>(this.sortList, this.filteredData, {
				resolveValue: (row: TRow, field: string) => this._resolveSortValue(row, field, rangeBuckets, sortKeyMap),
				rangeBuckets,
				locale
			})
		}
		return this.isEncryptionEnabled ? [...this.filteredData] : this.filteredData
	}

	protected _hasEncryptedRowFilterField(row: TRow, filter: IDataFilter | null, filterFields?: string[]): boolean {
		return hasEncryptedRowFilterField(row, filter, this.encryption, filterFields)
	}

	protected _hasUnindexedEncryptedFilter(filter: IDataFilter, sampleRows: TRow[]): boolean {
		return hasUnindexedEncryptedFilter(
			this.isEncryptionEnabled,
			filter,
			sampleRows,
			(field, rows) => this.isFieldEncrypted(field, rows),
			this.searchIndex,
			this.encryption
		)
	}

	/**
	 * Builds a synchronous filter evaluator for decryptedCache mode that never falls back
	 * to running evaluateFilter against encrypted ciphertext payloads.
	 */
	protected _createDecryptedCacheFilterEvaluator(
		filter: IDataFilter,
		normOpts?: INormalizeOptions
	): (row: TRow) => boolean {
		const filterFields = extractFilterFieldNames(filter)
		let warnedUncached = false
		return (row: TRow): boolean => {
			if (row === undefined || row === null) return false
			const dec = this.getDecryptedRow(row)
			if (dec !== undefined) {
				return evaluateFilter(filter, dec as TDataRow, normOpts)
			}
			if (this._hasEncryptedRowFilterField(row, filter, filterFields)) {
				if (!warnedUncached) {
					warnedUncached = true
					console.warn(
						'[Katlux Providers] Encrypted row skipped during filter evaluation because its decrypted cache entry is unavailable.'
					)
				}
				return false
			}
			return evaluateFilter(filter, row, normOpts)
		}
	}

	/**
	 * Evaluates an active filter across all rows in bounded chunks, decrypting cache misses on the fly
	 * so datasets larger than `_decryptedCacheMaxSize` never drop matching rows.
	 */
	protected async _filterEncryptedRowsStreaming(rows: TRow[], filter: IDataFilter): Promise<TRow[]> {
		const normOpts = this._getNormalizeOptions()
		const evaluator = this._activeFilterEvaluator
			?? this._createDecryptedCacheFilterEvaluator(filter, normOpts)
		const matched: TRow[] = []
		await this._decryptRowsOnDemandInChunks(
			rows,
			(row) => row,
			(chunk) => {
				for (let i = 0; i < chunk.length; i++) {
					const row = chunk[i]
					if (row === undefined || row === null) continue
					if (evaluator(row)) {
						matched.push(row)
					}
				}
			},
			{
				populateCacheIfFits: true,
				totalItemCount: rows.length
			}
		)
		return matched
	}

	protected _computeFilteredOnly(): void {
		if (!this._filterDirty) return
		if (!this.filter || this.filter.active === false) {
			this.filteredData = this.allData
			if (this._expectedRowCount !== undefined) {
				this.rowCount = Math.max(this._expectedRowCount, this._countDefinedRows())
			} else {
				this.rowCount = this._isSparse ? this._countDefinedRows() : this.filteredData.length
			}
		} else {
			const normOpts = this._getNormalizeOptions()
			const filterOpts = this._activeFilterEvaluator
				? { rowEvaluator: (row: TRow) => this._activeFilterEvaluator!(row), normalizeOptions: normOpts }
				: (this.encryption?.decryptedCache
					? { rowEvaluator: this._createDecryptedCacheFilterEvaluator(this.filter, normOpts), normalizeOptions: normOpts }
					: (normOpts ? { normalizeOptions: normOpts } : undefined))
			const { results } = filterData(this.allData, this.filter, filterOpts)
			this.filteredData = results as TRow[]
			this.rowCount = this.filteredData.length
		}
		this._filterDirty = false
		if (this.sortList.length > 0) {
			this._sortDirty = true
		} else {
			this._rowMap = this.isEncryptionEnabled ? [...this.filteredData] : this.filteredData
			this._sortDirty = false
		}
	}

	private _computeFilteredAndSorted(): void {
		this._computeFilteredOnly()

		if (this._sortDirty) {
			this._rowMap = this._buildSortedRowMap()
			this._sortDirty = false
		}

		if (!this.isEncryptionEnabled) {
			this.pageData = slicePageRows(this._rowMap, this.currentPage, this.pageSize, this._isSparse)
		}
	}

	override loadPageData(): void | Promise<void> {
		if (!this.isEncryptionEnabled) {
			this._executeLoadPageDataSync()
			return
		}
		if (this._inFlightLoad) {
			return this._inFlightLoad.then(() => {
				if (!this._filterDirty && !this._sortDirty) return
				return this.loadPageData()
			})
		}
		const promise = this._executeLoadPageData()
		this._inFlightLoad = promise
		return promise.finally(() => {
			if (this._inFlightLoad === promise) this._inFlightLoad = undefined
		})
	}

	protected _executeLoadPageDataSync(): void {
		if (this._filterDirty || !this.filter || this.filter.active === false) {
			this._activeFilterEvaluator = null
		}
		this.batchUpdates(() => {
			this.loading = true
			this.error = null
			try {
				this._computeFilteredAndSorted()
			} catch (err) {
				this.error = err
				console.warn('[Katlux Providers] CFlatClientDataProvider loadPageData error', err)
			} finally {
				this.loading = false
				this.initialLoad = false
			}
		})
	}

	protected async _executeLoadPageData(): Promise<void> {
		const filterActive = Boolean(this.filter && this.filter.active !== false)
		if (this._filterDirty) {
			this.warnIfEncryptedFilterWithoutSupport(this.filter, this.allData)
			if (this.searchIndex && filterActive) {
				this._activeFilterEvaluator = await this.searchIndex.createFilterEvaluator(this.filter)
			} else if (this.encryption?.decryptedCache && filterActive) {
				this._activeFilterEvaluator = this._createDecryptedCacheFilterEvaluator(this.filter!, this._getNormalizeOptions())
			} else {
				this._activeFilterEvaluator = null
			}
		} else if (!filterActive) {
			this._activeFilterEvaluator = null
		}

		await this.batchUpdates(async () => {
			this.loading = true
			this.error = null
			try {
				const needsVerification = Boolean(
					this.searchIndex &&
					filterActive &&
					this.searchIndex.requiresPostVerification(this.filter)
				)

				if (this._filterDirty) {
					if (this.encryption?.decryptedCache && filterActive && this._hasUnindexedEncryptedFilter(this.filter!, this.allData)) {
						this.filteredData = await this._filterEncryptedRowsStreaming(this.allData, this.filter!)
						this.rowCount = this.filteredData.length
						this._filterDirty = false
						if (this.sortList.length > 0) {
							this._sortDirty = true
						} else {
							this._rowMap = [...this.filteredData]
							this._sortDirty = false
						}
					} else {
						this._computeFilteredOnly()
					}

					if (needsVerification) {
						if (this.filteredData && this.filteredData.length > 0) {
							const matchingCipherRows = await verifyEncryptedFilterCandidates(
								this._getEncryptionHost(),
								this.filteredData,
								this.filter!,
								extractFilterFieldNames(this.filter!),
								(r, f, fields) => this._hasEncryptedRowFilterField(r, f, fields)
							)
							this.filteredData = matchingCipherRows
							this.rowCount = matchingCipherRows.length
						} else {
							this.filteredData = []
							this.rowCount = 0
						}
						if (this.sortList.length > 0) {
							this._sortDirty = true
						} else {
							this._rowMap = [...this.filteredData]
							this._sortDirty = false
						}
					}
				}

				if (this._sortDirty) {
					let sortKeyMap: Map<object, Record<string, unknown>> | undefined
					if (this.encryption?.decryptedCache && this.sortList.length > 0) {
						const rangeBuckets = this.encryption?.rangeBuckets || this.encryption?.shadowBuckets
						const encryptedSortFields = this.sortList
							.filter(s => this.isFieldEncrypted(s.field, this.filteredData) && !rangeBuckets?.[s.field])
							.map(s => s.field)
						if (encryptedSortFields.length > 0) {
							sortKeyMap = await this._buildEncryptedSortKeyMap(
								this.filteredData,
								(row) => row,
								encryptedSortFields
							)
						}
					}
					this._rowMap = this._buildSortedRowMap(sortKeyMap)
					this._sortDirty = false
				}

				const targetSlice = slicePageRows(this._rowMap, this.currentPage, this.pageSize, this._isSparse)
				if (targetSlice.length > 0) {
					if (this.encryption?.decryptedCache) {
						const decryptedRows = await this._resolveDecryptedRowsForSlice(targetSlice)
						this.pageData = this.searchIndex && this.filter
							? this.searchIndex.verifyDecryptedRows(decryptedRows, this.filter)
							: decryptedRows
					} else {
						const { rows, decrypted } = await this.decryptRows(targetSlice)
						this.pageData = decrypted && this.searchIndex && this.filter
							? this.searchIndex.verifyDecryptedRows(rows, this.filter)
							: (decrypted ? rows : targetSlice)
					}
				} else {
					this.pageData = []
				}
			} catch (err) {
				this.error = err
				console.warn('[Katlux Providers] CFlatClientDataProvider loadPageData error', err)
			} finally {
				this.loading = false
				this.initialLoad = false
			}
		})
	}

	async loadBatch(batchNumber: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.loadedBatches.has(batchNumber) || !this._rawSourceData) return

		const batchSize = this.batchSize
		const start = (batchNumber - 1) * batchSize
		const end = Math.min(start + batchSize, this._rawSourceData.length)
		if (start >= this._rawSourceData.length) return

		const chunk = this._rawSourceData.slice(start, end)
		const processed = await prepareIncomingEncryptedRows(this._getEncryptionHost(), chunk, { populateCache: true })
		const currentAllData = this.allData.slice()
		if (start > currentAllData.length) this._isSparse = true
		if (currentAllData.length < start + processed.rows.length) {
			currentAllData.length = start + processed.rows.length
		}
		for (let j = 0; j < processed.rows.length; j++) {
			currentAllData[start + j] = processed.rows[j]
		}

		this.loadedBatches.add(batchNumber)
		this._assignAllData(currentAllData, true)
		this._evictOldestBatchesIfNeeded(batchNumber)
		await this.loadPageData()

		const loadedCount = this._countDefinedRows()
		const expectedRowCount = this._expectedRowCount ?? this.rowCount
		emitBatchLoaded(this.onBatchLoaded, { pageNumber: batchNumber, rows: chunk, totalLoaded: loadedCount, rowCount: expectedRowCount })
		this.batchProgress = computeBatchProgress(loadedCount, expectedRowCount)
		this.notify()
	}

	async ensureRangeLoaded(startIndex: number, endIndex: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0 || this.batchLoad !== 'onDemand') return
		const missing = computeMissingBatchNumbers(startIndex, endIndex, this.batchSize, this._expectedRowCount ?? this.rowCount, this.loadedBatches)
		for (const b of missing) {
			await this.loadBatch(b)
		}
	}

	loadRange(startIndex: number, endIndex: number): Promise<void> {
		return this.ensureRangeLoaded(startIndex, endIndex)
	}

	override async resolveRangeRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0 || options?.signal?.aborted) return []
		if (typeof this.ensureRangeLoaded === 'function') await this.ensureRangeLoaded(startIndex, endIndex)
		if (options?.signal?.aborted) return []
		if (this._filterDirty || this._sortDirty) await this.loadPageData()
		if (options?.signal?.aborted) return []

		const rawSlice = this._rowMap.slice(startIndex, endIndex)
		const slice = this._isSparse ? rawSlice.filter(r => r !== undefined) : rawSlice
		if (!slice || slice.length === 0) return []
		if (!this.isEncryptionEnabled) return slice

		if (this.encryption?.decryptedCache) {
			const decryptedRows = await this._resolveDecryptedRowsForSlice(slice)
			return this.searchIndex && this.filter
				? this.searchIndex.verifyDecryptedRows(decryptedRows, this.filter)
				: decryptedRows
		}

		const { rows, decrypted } = await this.decryptRows(slice)
		return decrypted && this.searchIndex && this.filter
			? this.searchIndex.verifyDecryptedRows(rows, this.filter)
			: (decrypted ? rows : slice)
	}

	override getWindowRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		return this.resolveRangeRows(startIndex, endIndex, options)
	}

	hasMissingBatches(): boolean {
		if (this.batchLoad !== 'onDemand') return false
		return !areAllBatchesLoaded(this.batchSize, this._expectedRowCount ?? this.rowCount, this.loadedBatches.size)
	}

	isBatchLoaded(batchNumber: number): boolean {
		return this.loadedBatches.has(batchNumber)
	}

	isFullyLoaded(): boolean {
		return areAllBatchesLoaded(this.batchSize, this._expectedRowCount ?? this.rowCount, this.loadedBatches.size)
	}

	override getState(): IDataProviderState<TRow> {
		return {
			...super.getState(),
			isBatchLoading: this._isBatchLoading,
			batchProgress: this._batchProgress,
			loadedBatches: Array.from(this.loadedBatches)
		}
	}

	override setState(partial: Partial<IDataProviderState<TRow>>, options?: IDataProviderSetStateOptions): void {
		this.batchUpdates(() => {
			if (partial.isBatchLoading !== undefined && partial.isBatchLoading !== this._isBatchLoading) {
				this._isBatchLoading = partial.isBatchLoading
				this._pendingChangedKeys.add('isBatchLoading')
			}
			if (partial.batchProgress !== undefined) {
				this._batchProgress = partial.batchProgress
				this._pendingChangedKeys.add('batchProgress')
			}
			if (partial.loadedBatches) this.loadedBatches = new Set(partial.loadedBatches)
			super.setState(partial, options)
		})
	}
}
