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
	IDataProviderSetStateOptions
} from '../types'
import { isDataEncrypted, type ISetDataChunkedOptions } from './encryptionHelpers'
import { filterData, evaluateFilter, isEncryptedPayload, extractFilterFieldNames } from '../utils/filterLogic'
import type { INormalizeOptions } from '../utils/normalization'
import { sortData } from '../utils/sortLogic'

export class CFlatClientDataProvider<TRow = TDataRow> extends AEncryptedClientProvider<TRow> {
	private _allData: TRow[] = []
	filteredData: TRow[] = []

	// Reference map array holding active sorted & filtered row references
	protected _rowMap: TRow[] = []
	protected _filterDirty: boolean = true
	protected _sortDirty: boolean = true
	protected _activeFilterEvaluator: ((row: any) => boolean) | null = null
	protected _expectedRowCount?: number
	protected _isSparse: boolean = false

	batchSize: number | false = false
	batchLoad: 'initially' | 'onDemand' = 'initially'
	onDemandFilterPolicy: 'ingestAll' | 'warnOnly' = 'ingestAll'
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

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.batchSize !== undefined) {
			this.batchSize = options.batchSize
		}
		if (options?.batchLoad) {
			this.batchLoad = options.batchLoad
		}
		if (options?.onDemandFilterPolicy) {
			this.onDemandFilterPolicy = options.onDemandFilterPolicy
		}
		if (options?.onBatchLoaded) {
			this.onBatchLoaded = options.onBatchLoaded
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

		// Batch 1: Immediate ingestion and render
		const batch1 = data.slice(0, batchSize)
		if (this.isEncryptionEnabled) {
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, batch1)
			if (isPreEnc) {
				this.allData = batch1
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(batch1)
				}
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(batch1)
				}
			} else {
				const encBatch1 = await this.encryptRows(batch1)
				this._assignAllData(encBatch1, true)
				if (this.encryption?.decryptedCache) {
					for (let i = 0; i < encBatch1.length; i++) {
						this.cacheDecryptedRow(encBatch1[i], batch1[i])
					}
				}
			}
		} else {
			this.allData = batch1
		}
		this.isBatchLoading = this.batchLoad !== 'onDemand' && total > batchSize
		this.batchProgress = {
			loaded: batch1.length,
			total,
			percent: Math.min(99, Math.round((batch1.length / total) * 100))
		}
		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: 1,
					rows: batch1,
					totalLoaded: batch1.length,
					rowCount: total
				})
			} catch (e) {
				console.error('[Katlux Providers] onBatchLoaded error:', e)
			}
		}
		await this.loadPageData()

		if (this.batchLoad === 'onDemand' || this.allData.length >= total) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: Math.round((this.allData.length / total) * 100) }
			this.notify()
			return
		}

		// Sequential background chunking with event loop yields
		this.isBatchLoading = true
		this.batchProgress = {
			loaded: this.allData.length,
			total,
			percent: Math.min(99, Math.round((this.allData.length / total) * 100))
		}
		this.notify()

		let pageNum = 2
		for (let i = batchSize; i < total; i += batchSize) {
			await new Promise(resolve => setTimeout(resolve, 0))
			if (batchGen !== this._batchGeneration) return

			const nextChunk = data.slice(i, i + batchSize)
			let processedChunk = nextChunk
			if (this.isEncryptionEnabled) {
				const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, nextChunk)
				if (isPreEnc) {
					if (this.searchIndex) {
						await this.indexPreEncryptedRows(nextChunk)
					}
					if (this.encryption?.decryptedCache) {
						await this.populateDecryptedCache(nextChunk)
					}
				} else {
					processedChunk = await this.encryptRows(nextChunk)
					if (this.encryption?.decryptedCache) {
						for (let j = 0; j < processedChunk.length; j++) {
							this.cacheDecryptedRow(processedChunk[j], nextChunk[j])
						}
					}
				}
			}

			for (let j = 0; j < processedChunk.length; j++) {
				this.allData.push(processedChunk[j])
			}
			this._filterDirty = true
			this._sortDirty = true
			await this.loadPageData()

			if (this.onBatchLoaded) {
				try {
					this.onBatchLoaded({
						pageNumber: pageNum,
						rows: nextChunk,
						totalLoaded: this.allData.length,
						rowCount: total
					})
				} catch (e) {
					console.error('[Katlux Providers] onBatchLoaded error:', e)
				}
			}

			this.loadedBatches.add(pageNum)
			this.batchProgress = {
				loaded: this.allData.length,
				total,
				percent: Math.min(100, Math.round((this.allData.length / total) * 100))
			}
			this.notify()
			pageNum++
		}

		if (batchGen === this._batchGeneration) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: 100 }
			this.notify()
		}
	}

	protected async _setDataEncrypted(data: TRow[]): Promise<void> {
		this.loading = true
		this._expectedRowCount = undefined
		this._isSparse = false
		this.clearDecryptedCache()
		try {
			const rows = Array.isArray(data) ? data : []
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				this.allData = rows
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(rows)
				}
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRows(rows)
			this._assignAllData(encryptedRows, true)
			if (this.encryption?.decryptedCache) {
				for (let i = 0; i < encryptedRows.length; i++) {
					this.cacheDecryptedRow(encryptedRows[i], rows[i])
				}
			}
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
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				this.allData = rows
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(rows)
				}
				options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRowsChunked(rows, options)
			this._assignAllData(encryptedRows, true)
			if (this.encryption?.decryptedCache) {
				for (let i = 0; i < encryptedRows.length; i++) {
					this.cacheDecryptedRow(encryptedRows[i], rows[i])
				}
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

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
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
		if (this.searchIndex?.options) {
			return this.searchIndex.options
		}
		const effectiveLocale = this.encryption?.locale ?? this.locale ?? this._options?.locale
		if (effectiveLocale || this.encryption?.asciiFold || this.encryption?.normalizer) {
			return {
				locale: effectiveLocale,
				asciiFold: this.encryption?.asciiFold,
				normalizer: this.encryption?.normalizer
			}
		}
		return undefined
	}

	protected _countDefinedRows(): number {
		if (!this._isSparse) {
			return this.allData.length
		}
		let count = 0
		for (let i = 0; i < this.allData.length; i++) {
			if (this.allData[i] !== undefined) {
				count++
			}
		}
		return count
	}

	protected _resolveSortValue(row: any, field: string, rangeBuckets: any): any {
		if (!row || typeof row !== 'object') {
			return undefined
		}
		if (this.encryption?.decryptedCache) {
			const dec: any = this.getDecryptedRow(row)
			if (dec && dec[field] !== undefined) {
				return dec[field]
			}
		}
		const val = row[field]
		if (isEncryptedPayload(val) && rangeBuckets?.[field]) {
			if (row[`${field}_bucket`] !== undefined) return row[`${field}_bucket`]
			const entry = this.searchIndex?.getEntry(row, field)
			if (entry?.bucket !== undefined) return entry.bucket
		}
		return val
	}

	protected _buildSortedRowMap(): TRow[] {
		if (this.sortList.length > 0) {
			const encryption = this.encryption
			const rangeBuckets = (encryption as any)?.rangeBuckets || (encryption as any)?.shadowBuckets
			const locale = this.locale ?? this._options?.locale ?? encryption?.locale
			return sortData(this.sortList, this.filteredData as unknown as TDataRow[], {
				resolveValue: (row: any, field: string) => this._resolveSortValue(row, field, rangeBuckets),
				rangeBuckets,
				locale
			}) as TRow[]
		}
		return this.isEncryptionEnabled ? [...this.filteredData] : this.filteredData
	}

	protected _hasEncryptedRowFilterField(row: any, filter: IDataFilter | null, filterFields?: string[]): boolean {
		if (!row || typeof row !== 'object') return false
		if (isEncryptedPayload(row)) return true
		const fields = filterFields ?? (filter ? extractFilterFieldNames(filter) : [])
		return fields.some(f => Boolean(this.encryption?.fields?.includes(f)) || isEncryptedPayload(row[f]))
	}

	protected _hasUnindexedEncryptedFilter(filter: IDataFilter, sampleRows: TRow[]): boolean {
		if (!this.isEncryptionEnabled || !filter || filter.active === false) return false
		const filterFields = extractFilterFieldNames(filter)
		if (filterFields.length === 0) return false
		const rangeBuckets = (this.encryption as any)?.rangeBuckets || (this.encryption as any)?.shadowBuckets
		let hasWholeRowEnvelope = false
		for (let i = 0; i < sampleRows.length; i++) {
			const r = sampleRows[i]
			if (r !== undefined && r !== null) {
				if (isEncryptedPayload(r)) {
					hasWholeRowEnvelope = true
					break
				}
			}
		}
		for (const field of filterFields) {
			const fieldEncrypted = hasWholeRowEnvelope || this.isFieldEncrypted(field, sampleRows)
			if (!fieldEncrypted) continue
			const indexed = Boolean(this.searchIndex?.isFieldIndexed?.(field) || rangeBuckets?.[field])
			if (!indexed) {
				return true
			}
		}
		return false
	}

	/**
	 * Builds a synchronous filter evaluator for decryptedCache mode that never falls back
	 * to running evaluateFilter against encrypted ciphertext payloads.
	 */
	protected _createDecryptedCacheFilterEvaluator(
		filter: IDataFilter,
		normOpts?: INormalizeOptions
	): (row: any) => boolean {
		const filterFields = extractFilterFieldNames(filter)
		let warnedUncached = false
		return (row: any): boolean => {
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

	private _computeFilteredAndSorted(): void {
		// 1. Update filter if dirty
		if (this._filterDirty) {
			if (!this.filter || this.filter.active === false) {
				this.filteredData = this.allData
				if (this._expectedRowCount !== undefined) {
					const definedCount = this._countDefinedRows()
					this.rowCount = Math.max(this._expectedRowCount, definedCount)
				} else {
					this.rowCount = this._isSparse ? this._countDefinedRows() : this.filteredData.length
				}
			} else {
				const normOpts = this._getNormalizeOptions()
				const filterOpts = this._activeFilterEvaluator
					? { rowEvaluator: (row: any) => this._activeFilterEvaluator!(row), normalizeOptions: normOpts }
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

		// 2. Update sort & map array if dirty
		if (this._sortDirty) {
			this._rowMap = this._buildSortedRowMap()
			this._sortDirty = false
		}

		// 3. Serve a portion of the map array for the requested page
		if (!this.isEncryptionEnabled) {
			if (this.pageSize <= 0) {
				this.pageData = this._isSparse ? this._rowMap.filter(r => r !== undefined) : this._rowMap
			} else {
				const startIndex = (this.currentPage - 1) * this.pageSize
				const endIndex = startIndex + this.pageSize
				const sliced = this._rowMap.slice(startIndex, endIndex)
				this.pageData = this._isSparse ? sliced.filter(r => r !== undefined) : sliced
			}
		}
	}

	protected _inFlightLoad?: Promise<void>

	override loadPageData(): void | Promise<void> {
		if (!this.isEncryptionEnabled) {
			this._executeLoadPageDataSync()
			return
		}

		if (this._inFlightLoad) {
			return this._inFlightLoad.then(() => {
				if (!this._filterDirty && !this._sortDirty) {
					return
				}
				return this.loadPageData()
			})
		}

		const promise = this._executeLoadPageData()
		this._inFlightLoad = promise
		return promise.finally(() => {
			if (this._inFlightLoad === promise) {
				this._inFlightLoad = undefined
			}
		})
	}

	protected _executeLoadPageDataSync(): void {
		if (this._filterDirty) {
			this._activeFilterEvaluator = null
		} else if (!this.filter || this.filter.active === false) {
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
		if (this._filterDirty) {
			if (this.encryption?.decryptedCache && this.filter && this.filter.active !== false) {
				if (this._hasUnindexedEncryptedFilter(this.filter, this.allData)) {
					const uncached = this.allData.filter(r => r !== undefined && r !== null && !this.getDecryptedRow(r))
					if (uncached.length > 0) {
						await this.populateDecryptedCache(uncached)
					}
				}
			}
			this.warnIfEncryptedFilterWithoutSupport(this.filter, this.allData)
			if (this.searchIndex && this.filter && this.filter.active !== false) {
				this._activeFilterEvaluator = await this.searchIndex.createFilterEvaluator(this.filter)
			} else if (this.encryption?.decryptedCache && this.filter && this.filter.active !== false) {
				const normOpts = this._getNormalizeOptions()
				this._activeFilterEvaluator = this._createDecryptedCacheFilterEvaluator(this.filter, normOpts)
			} else {
				this._activeFilterEvaluator = null
			}
		} else if (!this.filter || this.filter.active === false) {
			this._activeFilterEvaluator = null
		}

		// Encrypted path: keep loading = true until decryption completes
		await this.batchUpdates(async () => {
			this.loading = true
			this.error = null
			try {
				if (this.encryption?.decryptedCache && this.sortList.length > 0) {
					const hasEncryptedSort = this.sortList.some(s => this.isFieldEncrypted(s.field, this.allData))
					if (hasEncryptedSort) {
						const uncached = this.allData.filter(r => r !== undefined && r !== null && !this.getDecryptedRow(r))
						if (uncached.length > 0) {
							await this.populateDecryptedCache(uncached)
						}
					}
				}

				const needsVerification = Boolean(
					this.searchIndex &&
					this.filter &&
					this.filter.active !== false &&
					this.searchIndex.requiresPostVerification(this.filter)
				)

				if (needsVerification) {
					const wasFilterDirty = this._filterDirty
					if (wasFilterDirty) {
						this._computeFilteredAndSorted()
						if (this.filteredData && this.filteredData.length > 0) {
							const candidates = this.filteredData
							let decryptedCandidates: (TRow | undefined)[] = []
							let decryptionOk = true
							if (this.encryption?.decryptedCache) {
								const uncached = candidates.filter(r => r !== undefined && r !== null && !this.getDecryptedRow(r))
								if (uncached.length > 0) {
									const { rows: newlyDecrypted, decrypted } = await this.decryptRows(uncached)
									decryptionOk = decrypted
									if (decrypted) {
										for (let i = 0; i < uncached.length; i++) {
											this.cacheDecryptedRow(uncached[i], newlyDecrypted[i])
										}
									}
								}
								decryptedCandidates = candidates.map(r => this.getDecryptedRow(r))
							} else {
								const { rows, decrypted } = await this.decryptRows(candidates)
								decryptionOk = decrypted
								decryptedCandidates = decrypted ? rows : []
							}

							const matchingCipherRows: TRow[] = []
							let warnedUncached = false
							const filterFields = extractFilterFieldNames(this.filter!)
							for (let i = 0; i < candidates.length; i++) {
								const cand = candidates[i]
								const dec = decryptedCandidates[i]
								if (!dec) {
									if (this._hasEncryptedRowFilterField(cand, this.filter, filterFields) || !decryptionOk) {
										if (!warnedUncached) {
											warnedUncached = true
											console.warn(
												'[Katlux Providers] Encrypted candidate skipped during search verification because decryption was unavailable.'
											)
										}
										continue
									}
									if (this.searchIndex!.verifyDecryptedRow(cand, this.filter)) {
										matchingCipherRows.push(cand)
									}
									continue
								}
								if (this.searchIndex!.verifyDecryptedRow(dec, this.filter)) {
									matchingCipherRows.push(cand)
								}
							}
							this.filteredData = matchingCipherRows
							this.rowCount = matchingCipherRows.length
						} else {
							this.filteredData = []
							this.rowCount = 0
						}

						this._rowMap = this._buildSortedRowMap()
						this._sortDirty = false
					} else if (this._sortDirty) {
						this._rowMap = this._buildSortedRowMap()
						this._sortDirty = false
					}
				} else {
					this._computeFilteredAndSorted()
				}

				const rawSlice = this.pageSize <= 0
					? this._rowMap
					: this._rowMap.slice((this.currentPage - 1) * this.pageSize, (this.currentPage - 1) * this.pageSize + this.pageSize)
				const targetSlice = this._isSparse ? rawSlice.filter(r => r !== undefined) : rawSlice

				if (targetSlice && targetSlice.length > 0) {
					if (this.encryption?.decryptedCache) {
						const uncached = targetSlice.filter(r => r !== undefined && r !== null && !this.getDecryptedRow(r))
						if (uncached.length > 0) {
							const { rows: newlyDecrypted, decrypted } = await this.decryptRows(uncached)
							if (decrypted) {
								for (let i = 0; i < uncached.length; i++) {
									this.cacheDecryptedRow(uncached[i], newlyDecrypted[i])
								}
							}
						}
						const decryptedRows = targetSlice.map(r => this.getDecryptedRow(r) ?? r)
						const verified = this.searchIndex && this.filter
							? this.searchIndex.verifyDecryptedRows(decryptedRows, this.filter)
							: decryptedRows
						this.pageData = verified
					} else {
						const { rows, decrypted } = await this.decryptRows(targetSlice)
						const verified = decrypted && this.searchIndex && this.filter
							? this.searchIndex.verifyDecryptedRows(rows, this.filter)
							: (decrypted ? rows : targetSlice)
						this.pageData = verified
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

	override async loadMore(): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches()) {
			const total = this._expectedRowCount ?? this.rowCount
			const totalBatches = Math.ceil(total / (this.batchSize as number))
			for (let b = 1; b <= totalBatches; b++) {
				if (!this.loadedBatches.has(b)) {
					await this.loadBatch(b)
					break
				}
			}
		}
	}

	async loadBatch(batchNumber: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.loadedBatches.has(batchNumber)) return
		if (!this._rawSourceData) return

		const batchSize = this.batchSize
		const start = (batchNumber - 1) * batchSize
		const end = Math.min(start + batchSize, this._rawSourceData.length)
		if (start >= this._rawSourceData.length) return

		const chunk = this._rawSourceData.slice(start, end)
		let processedChunk = chunk
		if (this.isEncryptionEnabled) {
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, chunk)
			if (isPreEnc) {
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(chunk)
				}
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(chunk)
				}
			} else {
				processedChunk = await this.encryptRows(chunk)
				if (this.encryption?.decryptedCache) {
					for (let j = 0; j < processedChunk.length; j++) {
						this.cacheDecryptedRow(processedChunk[j], chunk[j])
					}
				}
			}
		}

		const currentAllData = this.allData
		const prevLen = currentAllData.length
		if (start > prevLen) {
			this._isSparse = true
		}
		if (currentAllData.length < start + processedChunk.length) {
			currentAllData.length = start + processedChunk.length
		}
		for (let j = 0; j < processedChunk.length; j++) {
			currentAllData[start + j] = processedChunk[j]
		}

		this.loadedBatches.add(batchNumber)
		this._filterDirty = true
		this._sortDirty = true
		await this.loadPageData()

		const loadedCount = this._countDefinedRows()
		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: batchNumber,
					rows: chunk,
					totalLoaded: loadedCount,
					rowCount: this.rowCount
				})
			} catch (e) {
				console.error('[Katlux Providers] onBatchLoaded error:', e)
			}
		}

		this.batchProgress = {
			loaded: loadedCount,
			total: this.rowCount,
			percent: Math.min(100, Math.round((loadedCount / this.rowCount) * 100))
		}
		this.notify()
	}

	async ensureRangeLoaded(startIndex: number, endIndex: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.batchLoad !== 'onDemand') return
		if (endIndex <= startIndex) return

		const batchSize = this.batchSize
		const startBatch = Math.floor(startIndex / batchSize) + 1
		const endBatch = Math.floor(Math.max(startIndex, endIndex - 1) / batchSize) + 1
		const maxBatch = this.rowCount > 0 ? Math.ceil(this.rowCount / batchSize) : Infinity

		for (let b = startBatch; b <= endBatch && b <= maxBatch; b++) {
			if (!this.loadedBatches.has(b)) {
				await this.loadBatch(b)
			}
		}
	}

	loadRange(startIndex: number, endIndex: number): Promise<void> {
		return this.ensureRangeLoaded(startIndex, endIndex)
	}

	override async resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0) return []

		if (typeof this.ensureRangeLoaded === 'function') {
			await this.ensureRangeLoaded(startIndex, endIndex)
		}

		if (this._filterDirty || this._sortDirty) {
			await this.loadPageData()
		}

		const rawSlice = this._rowMap.slice(startIndex, endIndex)
		const slice = this._isSparse ? rawSlice.filter(r => r !== undefined) : rawSlice
		if (!slice || slice.length === 0) return []

		if (!this.isEncryptionEnabled) {
			return slice
		}

		if (this.encryption?.decryptedCache) {
			const allCached = slice.every(r => this.getDecryptedRow(r) !== undefined)
			if (allCached) {
				return slice.map(r => this.getDecryptedRow(r)!)
			}
		}

		const { rows, decrypted } = await this.decryptRows(slice)
		if (decrypted && this.encryption?.decryptedCache) {
			for (let i = 0; i < slice.length; i++) {
				this.cacheDecryptedRow(slice[i], rows[i])
			}
		}

		const verified = decrypted && this.searchIndex && this.filter
			? this.searchIndex.verifyDecryptedRows(rows, this.filter)
			: (decrypted ? rows : slice)

		return verified
	}

	override getWindowRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		return this.resolveRangeRows(startIndex, endIndex)
	}

	hasMissingBatches(): boolean {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return false
		if (this.batchLoad !== 'onDemand') return false
		const total = this._expectedRowCount ?? this.rowCount
		if (total <= 0) return false
		const totalBatches = Math.ceil(total / this.batchSize)
		return this.loadedBatches.size < totalBatches
	}

	isBatchLoaded(batchNumber: number): boolean {
		return this.loadedBatches.has(batchNumber)
	}

	isFullyLoaded(): boolean {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return true
		const total = this._expectedRowCount ?? this.rowCount
		if (total <= 0) return true
		const totalBatches = Math.ceil(total / this.batchSize)
		return this.loadedBatches.size >= totalBatches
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
			if (partial.loadedBatches) {
				this.loadedBatches = new Set(partial.loadedBatches)
			}
			super.setState(partial, options)
		})
	}
}

