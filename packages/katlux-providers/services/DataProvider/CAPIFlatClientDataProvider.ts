import type { IDataResult, IDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy, TDataRow, IDataFilter, IDataSort } from '../types'
import { CFlatClientDataProvider } from './CFlatClientDataProvider';
import type { AAPIDataProvider } from './AAPIDataProvider';
import { getCipherProvider, isDataEncrypted, buildEncryptionContext, clearCachedCipherProvider } from './encryptionHelpers';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { getSSRData, fetchWithSSR, clearSSRData } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'

export class CAPIFlatClientDataProvider<TRow = TDataRow> extends CFlatClientDataProvider<TRow> implements AAPIDataProvider {

	apiUrl: string = ""
	contextKey: string = ""
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined
	protected _isAccumulating: boolean = false
	protected _inFlightLoadMore: boolean = false
	protected _inFlightBatches: Map<number, Promise<void>> = new Map()
	protected _currentOnDemandBatch?: number
	private _lastDataReceivedPromise: Promise<void> | null = null

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.apiUrl) this.apiUrl = options.apiUrl
		if ((options as any)?.url) this.apiUrl = (options as any).url
		if (options?.cacheStrategy) {
			this.cacheStrategy = options.cacheStrategy
			this.requestProvider.setCacheProvider(options.cacheStrategy)
		}
		if (options?.cacheLifetime !== undefined) {
			this.cacheLifetime = options.cacheLifetime
			this.requestProvider.setCacheLifetime(options.cacheLifetime)
		}
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.contextKey) this.contextKey = options.contextKey
		if (options?.onDemandFilterPolicy) {
			this.onDemandFilterPolicy = options.onDemandFilterPolicy
		}
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}

		// Connect RequestProvider data reception to this provider's data flow
		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				const normalized = normalizeDataResult<TRow>(data)
				const rows = normalized ? normalized.rows : ((data.rows || data) as TRow[])
				const incomingRows = Array.isArray(rows) ? rows : []
				if (normalized?.rowCount !== undefined) {
					this._expectedRowCount = normalized.rowCount
					this.rowCount = normalized.rowCount
				}
				this._lastDataReceivedPromise = (async () => {
					let processed = incomingRows
					if (this.isEncryptionEnabled && incomingRows.length > 0) {
						const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, incomingRows)
						if (isPreEnc) {
							if (this.searchIndex) {
								await this.indexPreEncryptedRows(incomingRows)
							}
						} else if (this.encryption?.fields && this.encryption.fields.length > 0) {
							processed = await this.encryptRows(incomingRows)
						}
					}
					if (this.batchLoad === 'onDemand' && this._currentOnDemandBatch !== undefined) {
						const batchNum = this._currentOnDemandBatch
						const batchSize = typeof this.batchSize === 'number' ? this.batchSize : processed.length
						const targetIndex = (batchNum - 1) * batchSize
						if (this.allData.length < targetIndex + processed.length) {
							this.allData.length = targetIndex + processed.length
						}
						this.allData.splice(targetIndex, processed.length, ...processed)
					} else if (this._isAccumulating) {
						const idKey = this.idKey || 'id'
						const getId = (r: any) => (r && typeof r === 'object' ? (r[idKey] ?? r.id ?? r._id) : undefined)
						const existingIds = new Set(
							this.allData
								.map(getId)
								.filter(id => id !== undefined && id !== null)
						)
						const uniqueIncoming = existingIds.size > 0
							? processed.filter((r: any) => {
								const id = getId(r)
								return id === undefined || id === null || !existingIds.has(id)
							})
							: processed
						this.allData = [...this.allData, ...uniqueIncoming]
					} else {
						this.allData = processed
					}
					this._filterDirty = true
					this._sortDirty = true
					if (!(this.batchLoad === 'onDemand' && this._currentOnDemandBatch !== undefined)) {
						await this.loadPageData()
					}
					this.notify()
				})()
			}
		})
	}

	override get hasMore(): boolean {
		const expectedTotal = this._expectedRowCount ?? this._rowCount
		if (expectedTotal <= 0) return false
		if (this.allData.length < expectedTotal) {
			return true
		}
		return (this._currentPage * this._pageSize) < this._rowCount
	}

	override async loadMore(): Promise<void> {
		if (!this.hasMore || this.loading || this._inFlightLoadMore) return
		if (this.batchLoad === 'onDemand' && typeof this.batchSize === 'number' && this.batchSize > 0) {
			const total = this._expectedRowCount ?? this.rowCount
			const totalBatches = Math.ceil(total / this.batchSize)
			for (let b = 1; b <= totalBatches; b++) {
				if (!this.loadedBatches.has(b)) {
					await this.loadBatch(b)
					await this.nextPage()
					return
				}
			}
			await this.nextPage()
			return
		}
		const expectedTotal = this._expectedRowCount ?? this.rowCount
		if (this.allData.length >= expectedTotal) {
			await this.nextPage()
			return
		}
		this._inFlightLoadMore = true
		this._isAccumulating = true
		try {
			if (this.apiUrl) {
				const nextPage = Math.floor(this.allData.length / this.pageSize) + 1
				this._currentPage = nextPage
				await this.requestProvider.registerRequest<any>(this.apiUrl, {
					query: {
						pageNumber: nextPage,
						pageSize: this.pageSize
					},
					deduplicate: this.deduplicate,
					context: this.context,
					skipDecryption: Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
				})
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
			} else {
				await this.setCurrentPage(this.currentPage + 1)
			}
		} finally {
			this._isAccumulating = false
			this._inFlightLoadMore = false
		}
	}



	override setEncryption(encryption?: IProviderEncryptionOptions): void {
		super.setEncryption(encryption)
		this.requestProvider.setEncryption(encryption)
	}

	override clearEncryption(): void {
		super.clearEncryption()
		this.requestProvider.clearEncryption()
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	setCacheStrategy(strategy: ECacheStrategy) {
		this.cacheStrategy = strategy
		this.requestProvider.setCacheProvider(strategy)
	}

	setCacheLifetime(lifetime: number) {
		this.cacheLifetime = lifetime
		this.requestProvider.setCacheLifetime(lifetime)
	}

	override async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		const batchGen = ++this._batchGeneration
		this._isAccumulating = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.loading = true
		this.error = null
		this.notify()

		const disableCache = options?.disableCache ?? false
		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))

		// If batchSize is configured as a positive number:
		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._fetchBatched(batchGen, disableCache, shouldSkipDecryption)
			return
		}

		const fetcher = async (): Promise<any> => {
			const promise = this.requestProvider.registerRequest<any>(this.apiUrl, {
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache,
				skipDecryption: shouldSkipDecryption
			})
			if (this.SSR && typeof window === 'undefined') return await promise
			const res = await promise
			return res
		}
		const key = `${this.contextKey}`

		// 1. Hydration: use already-fetched SSR data on client
		if (this.contextKey && this.initialLoad && !disableCache) {
			let result = getSSRData<any>(key, this.context)
			if (result) {
				const cipherProvider = getCipherProvider(this.encryption)
				if (cipherProvider && isDataEncrypted(cipherProvider, result)) {
					result = await cipherProvider.decrypt(result, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				} else if (!shouldSkipDecryption && cipherProvider && (this.encryption?.fields && this.encryption.fields.length > 0)) {
					result = await cipherProvider.decrypt(result, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				}
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					let rows = normalized.rows
					if (this.isEncryptionEnabled && rows.length > 0) {
						const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
						if (isPreEnc) {
							if (this.searchIndex) {
								await this.indexPreEncryptedRows(rows)
							}
						} else if (this.encryption?.fields && this.encryption.fields.length > 0) {
							rows = await this.encryptRows(rows)
						}
					}
					this.allData = rows
					this.loadedBatches.add(1)
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()
					return
				}
			}
		}

		// 2. Server-side: use fetchWithSSR for hydration serialization
		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) {
				clearSSRData(key, this.context)
			}
			try {
				const result = await fetchWithSSR<any>(key, fetcher, this.context)
				// Major 6: If result is an encrypted envelope on SSR, do not fail or reset rows.
				// It is serialized in Nuxt hydration state for client-side zero-knowledge decryption.
				if (result && typeof result === 'object' && (result.__encrypted === true || result.ciphertext)) {
					return
				}
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					this.allData = normalized.rows
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					return
				}
			} finally {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
		}

		// 3. Non-SSR client: await request
		if (!this.SSR) {
			try {
				await this.requestProvider.registerRequest<any>(this.apiUrl, {
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache,
					skipDecryption: shouldSkipDecryption
				})
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
				this.error = null
			} catch (err) {
				this.error = err
			} finally {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
			return
		}

		// 4. SSR client-side fallback: await the request
		try {
			await fetcher()
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
		} catch (err) {
			this.error = err
		} finally {
			this.initialLoad = false
			this.loading = false
			this.notify()
		}
	}

	protected async _fetchBatched(batchGen: number, disableCache: boolean, shouldSkipDecryption: boolean): Promise<void> {
		const batchSize = this.batchSize as number
		const key = `${this.contextKey}`

		// 1. Hydration: use already-fetched SSR data on client if available
		if (this.contextKey && this.initialLoad && !disableCache) {
			let result = getSSRData<any>(key, this.context)
			if (result) {
				const cipherProvider = getCipherProvider(this.encryption)
				if (cipherProvider && isDataEncrypted(cipherProvider, result)) {
					result = await cipherProvider.decrypt(result, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				} else if (!shouldSkipDecryption && cipherProvider && (this.encryption?.fields && this.encryption.fields.length > 0)) {
					result = await cipherProvider.decrypt(result, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				}
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					let rows = normalized.rows
					if (this.isEncryptionEnabled && rows.length > 0) {
						const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
						if (isPreEnc) {
							if (this.searchIndex) {
								await this.indexPreEncryptedRows(rows)
							}
						} else if (this.encryption?.fields && this.encryption.fields.length > 0) {
							rows = await this.encryptRows(rows)
						}
					}
					this.allData = rows
					this.loadedBatches.add(1)
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()

					if (this.batchLoad !== 'onDemand' && this.allData.length < (this._expectedRowCount ?? this.rowCount) && normalized.rows.length >= batchSize) {
						this._streamRemainingBatches(batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
					}
					return
				}
			}
		}

		// 2. Server-side SSR: only fetch Batch 1 to minimize SSR payload
		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) {
				clearSSRData(key, this.context)
			}
			try {
				const result = await fetchWithSSR<any>(key, async () => {
					return this.requestProvider.registerRequest<any>(this.apiUrl, {
						query: { pageNumber: 1, pageSize: batchSize },
						deduplicate: this.deduplicate,
						context: this.context,
						disableCache,
						skipDecryption: shouldSkipDecryption
					})
				}, this.context)

				if (result && typeof result === 'object' && (result.__encrypted === true || result.ciphertext)) {
					return
				}
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					this.allData = normalized.rows
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					return
				}
			} finally {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
			return
		}

		// 3. Client: Fetch Batch 1
		let batch1Result: any
		try {
			batch1Result = await this.requestProvider.registerRequest<any>(this.apiUrl, {
				query: { pageNumber: 1, pageSize: batchSize },
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache,
				skipDecryption: shouldSkipDecryption
			})
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
			this.error = null
		} catch (err) {
			if (batchGen === this._batchGeneration) {
				this.error = err
				this.initialLoad = false
				this.loading = false
				this.isBatchLoading = false
				this.notify()
			}
			return
		}

		if (batchGen !== this._batchGeneration) return

		// Batch 1 is rendered! Set initial loading flags to false
		this.initialLoad = false
		this.loading = false
		const norm1 = normalizeDataResult<TRow>(batch1Result)
		const batch1Rows = norm1 ? norm1.rows : ((batch1Result?.rows || batch1Result) as TRow[]) || []
		this.loadedBatches.add(1)

		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: 1,
					rows: batch1Rows,
					totalLoaded: this.allData.length,
					rowCount: this._expectedRowCount ?? this.rowCount
				})
			} catch (e) {
				console.error('[Katlux Providers] onBatchLoaded error:', e)
			}
		}

		// Check if everything is loaded or onDemand
		const expectedTotal = this._expectedRowCount ?? this.rowCount
		if (this.allData.length >= expectedTotal || batch1Rows.length < batchSize || this.batchLoad === 'onDemand') {
			this.isBatchLoading = false
			const loadedCount = this.allData.filter(r => r !== undefined).length
			this.batchProgress = {
				loaded: loadedCount,
				total: expectedTotal,
				percent: expectedTotal > 0 ? Math.min(100, Math.round((loadedCount / expectedTotal) * 100)) : 100
			}
			this.notify()
			return
		}

		// 4. Stream remaining batches sequentially in background
		await this._streamRemainingBatches(batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
	}

	protected async _streamRemainingBatches(
		batchGen: number,
		batchSize: number,
		disableCache: boolean,
		shouldSkipDecryption: boolean,
		startPage: number = 2
	): Promise<void> {
		this.isBatchLoading = true
		this._isAccumulating = true
		const expectedTotal = this._expectedRowCount ?? this.rowCount
		this.batchProgress = {
			loaded: this.allData.length,
			total: expectedTotal,
			percent: expectedTotal > 0 ? Math.min(99, Math.round((this.allData.length / expectedTotal) * 100)) : 0
		}
		this.notify()

		let currentPageNumber = startPage
		while (
			this._isAccumulating &&
			batchGen === this._batchGeneration &&
			this.allData.length < (this._expectedRowCount ?? this.rowCount)
		) {
			try {
				const batchRes = await this.requestProvider.registerRequest<any>(this.apiUrl, {
					query: { pageNumber: currentPageNumber, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache,
					skipDecryption: shouldSkipDecryption
				})
				if (batchGen !== this._batchGeneration) return
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
				const normBatch = normalizeDataResult<TRow>(batchRes)
				const batchRows = normBatch ? normBatch.rows : ((batchRes?.rows || batchRes) as TRow[]) || []
				this.loadedBatches.add(currentPageNumber)

				const currentExpected = this._expectedRowCount ?? this.rowCount
				if (this.onBatchLoaded) {
					try {
						this.onBatchLoaded({
							pageNumber: currentPageNumber,
							rows: batchRows,
							totalLoaded: this.allData.length,
							rowCount: currentExpected
						})
					} catch (e) {
						console.error('[Katlux Providers] onBatchLoaded error:', e)
					}
				}

				this.batchProgress = {
					loaded: this.allData.length,
					total: currentExpected,
					percent: currentExpected > 0 ? Math.min(100, Math.round((this.allData.length / currentExpected) * 100)) : 100
				}
				this.notify()

				if (batchRows.length === 0 || batchRows.length < batchSize) {
					break
				}
				currentPageNumber++
			} catch (err) {
				if (batchGen === this._batchGeneration) {
					console.warn(`[Katlux Providers] Background batch ${currentPageNumber} failed:`, err)
					this.isBatchLoading = false
					this._isAccumulating = false
					this.notify()
				}
				return
			}
		}

		if (batchGen === this._batchGeneration) {
			const finalExpected = this._expectedRowCount ?? this.rowCount
			this.isBatchLoading = false
			this._isAccumulating = false
			this.batchProgress = {
				loaded: this.allData.length,
				total: finalExpected,
				percent: 100
			}
			this.notify()
		}
	}

	override async loadBatch(batchNumber: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.loadedBatches.has(batchNumber)) return
		if (this._inFlightBatches.has(batchNumber)) {
			return this._inFlightBatches.get(batchNumber)
		}

		const batchGen = this._batchGeneration
		const batchSize = this.batchSize
		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))

		const loadPromise = (async () => {
			this.isBatchLoading = true
			this._currentOnDemandBatch = batchNumber
			try {
				const batchRes = await this.requestProvider.registerRequest<any>(this.apiUrl, {
					query: { pageNumber: batchNumber, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache: false,
					skipDecryption: shouldSkipDecryption
				})

				if (batchGen !== this._batchGeneration) return

				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}

				const normBatch = normalizeDataResult<TRow>(batchRes)
				const batchRows = normBatch ? normBatch.rows : ((batchRes?.rows || batchRes) as TRow[]) || []

				// Splicing fallback if onDataReceived did not place items at targetIndex
				const targetIndex = (batchNumber - 1) * batchSize
				if (
					(this.allData[targetIndex] === undefined || this.allData.length <= targetIndex) &&
					batchRows.length > 0
				) {
					if (this.allData.length < targetIndex + batchRows.length) {
						this.allData.length = targetIndex + batchRows.length
					}
					this.allData.splice(targetIndex, batchRows.length, ...batchRows)
					this._filterDirty = true
					this._sortDirty = true
					if (!(this.batchLoad === 'onDemand' && this._currentOnDemandBatch !== undefined)) {
						await this.loadPageData()
					}
				}

				this.loadedBatches.add(batchNumber)
				this._filterDirty = true
				this._sortDirty = true
				await this.loadPageData()

				const loadedCount = this.allData.filter(r => r !== undefined).length
				if (this.onBatchLoaded) {
					try {
						this.onBatchLoaded({
							pageNumber: batchNumber,
							rows: batchRows,
							totalLoaded: loadedCount,
							rowCount: this.rowCount
						})
					} catch (e) {
						console.error('[Katlux Providers] onBatchLoaded error:', e)
					}
				}

				const expectedTotal = this._expectedRowCount ?? this.rowCount
				this.batchProgress = {
					loaded: loadedCount,
					total: expectedTotal,
					percent: expectedTotal > 0 ? Math.min(100, Math.round((loadedCount / expectedTotal) * 100)) : 100
				}
				this.notify()
			} catch (err) {
				if (batchGen === this._batchGeneration) {
					console.warn(`[Katlux Providers] On-demand batch ${batchNumber} failed:`, err)
					this.error = err
					this.notify()
				}
				throw err
			} finally {
				this._inFlightBatches.delete(batchNumber)
				this._currentOnDemandBatch = undefined
				this.isBatchLoading = this._inFlightBatches.size > 0
				this.notify()
			}
		})()

		this._inFlightBatches.set(batchNumber, loadPromise)
		return loadPromise
	}

	override async ensureRangeLoaded(startIndex: number, endIndex: number): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.batchLoad !== 'onDemand') return
		if (endIndex <= startIndex) return

		const batchSize = this.batchSize
		const startBatch = Math.floor(startIndex / batchSize) + 1
		const endBatch = Math.floor(Math.max(startIndex, endIndex - 1) / batchSize) + 1
		const total = this._expectedRowCount ?? this.rowCount
		const maxBatch = total > 0 ? Math.ceil(total / batchSize) : Infinity

		for (let b = startBatch; b <= endBatch && b <= maxBatch; b++) {
			if (!this.loadedBatches.has(b)) {
				await this.loadBatch(b)
			}
		}
	}

	override loadRange(startIndex: number, endIndex: number): Promise<void> {
		return this.ensureRangeLoaded(startIndex, endIndex)
	}

	override async setCurrentPage(currentPage: number): Promise<void> {
		this._currentPage = currentPage
		this._pendingChangedKeys.add('currentPage')

		if (
			this.batchLoad === 'onDemand' &&
			typeof this.batchSize === 'number' &&
			this.batchSize > 0 &&
			this.pageSize > 0
		) {
			const startIndex = (currentPage - 1) * this.pageSize
			const endIndex = startIndex + this.pageSize
			await this.ensureRangeLoaded(startIndex, endIndex)
		}

		await this.loadPageData()
		this.notify()
	}

	async ingestAllBatches(): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		const total = this._expectedRowCount ?? this.rowCount
		if (total <= 0) return
		const totalBatches = Math.ceil(total / this.batchSize)
		for (let b = 1; b <= totalBatches; b++) {
			if (!this.loadedBatches.has(b)) {
				await this.loadBatch(b)
			}
		}
	}

	override async setFilter(filter: IDataFilter | null, immediate: boolean = false): Promise<void> {
		if (
			this.batchLoad === 'onDemand' &&
			this.hasMissingBatches() &&
			filter &&
			filter.active !== false
		) {
			if (this.onDemandFilterPolicy === 'ingestAll') {
				console.warn(
					'[Katlux Providers] Client-side filter applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches()
			} else {
				console.warn(
					'[Katlux Providers] Client-side filter applied while on-demand batches are partially loaded. Some matching records may not be in memory.'
				)
			}
		}
		const res = super.setFilter(filter, immediate)
		if (res instanceof Promise) await res
		if (immediate) {
			await this.loadPageData()
		}
	}

	override async setSortList(sortList: IDataSort[], immediate: boolean = false): Promise<void> {
		if (
			this.batchLoad === 'onDemand' &&
			this.hasMissingBatches() &&
			sortList &&
			sortList.length > 0
		) {
			if (this.onDemandFilterPolicy === 'ingestAll') {
				console.warn(
					'[Katlux Providers] Client-side sort applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches()
			} else {
				console.warn(
					'[Katlux Providers] Client-side sort applied while on-demand batches are partially loaded. Some matching records may not be in memory.'
				)
			}
		}
		const res = super.setSortList(sortList, immediate)
		if (res instanceof Promise) await res
		if (immediate) {
			await this.loadPageData()
		}
	}

	override async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches() && this._inFlightBatches.size === 0) {
			const hasActiveFilter = Boolean(this.filter && this.filter.active !== false)
			const hasActiveSort = Boolean(this.sortList && this.sortList.length > 0)
			if (hasActiveFilter || hasActiveSort) {
				if (this.onDemandFilterPolicy === 'ingestAll') {
					console.warn(
						'[Katlux Providers] Filter or sort applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate client-side results.'
					)
					await this.ingestAllBatches()
				} else {
					console.warn(
						'[Katlux Providers] Client-side filter or sort applied while on-demand batches are partially loaded. Some matching records may not be in memory.'
					)
				}
			}
		}
		return super.loadPageData()
	}

	async setAPIUrl(url: string) {
		this._batchGeneration++
		this._isAccumulating = false
		this.isBatchLoading = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.apiUrl = url
		if (!this.contextKey) {
			this.setContextKey(url)
		}

		// Synchronous SSR hydration check on client
		if (this.SSR && this.initialLoad) {
			let ssrData = getSSRData<any>(this.contextKey, this.context)
			if (ssrData) {
				const cipherProvider = getCipherProvider(this.encryption)
				const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
				if (!shouldSkipDecryption && cipherProvider && (isDataEncrypted(cipherProvider, ssrData) || (this.encryption?.fields && this.encryption.fields.length > 0))) {
					ssrData = await cipherProvider.decrypt(ssrData, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				}
				const normalized = normalizeDataResult(ssrData)
				if (normalized) {
					this.allData = normalized.rows
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()
					return
				}
			}
		}

		if (this.allData.length === 0) {
			await this.refreshData()
		} else {
			this.loading = false
			this.notify()
		}
	}

	async create(item: TRow): Promise<void> {
		if (!this.apiUrl) return

		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'POST',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			let newItem: any
			if (result && typeof result === 'object' && 'item' in result) {
				newItem = (result as { item: TRow }).item
			} else {
				await this.refresh(true)
				return
			}

			if (this.isEncryptionEnabled) {
				const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, newItem)
				if (isPreEnc) {
					if (this.searchIndex) {
						await this.indexPreEncryptedRows([newItem])
					}
				} else {
					const encryptedRows = await this.encryptRows([newItem])
					newItem = encryptedRows[0]
				}
			}

			this.allData = [...this.allData, newItem]
			this._filterDirty = true
			this._sortDirty = true
			this.rowCount = this.allData.length
			await this.loadPageData() // Refresh view

			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl, this.context)
			}
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}

	async update(item: TRow): Promise<void> {
		if (!this.apiUrl) return

		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			const targetId = (item as any)[this.idKey] ?? (item as any).id
			const index = this.allData.findIndex(row => {
				const rowId = (row as any)[this.idKey] ?? (row as any).id
				return rowId === targetId
			})
			if (index !== -1) {
				let updatedPlain: any
				if (result && typeof result === 'object' && 'item' in result) {
					updatedPlain = (result as { item: TRow }).item
				} else if (result && typeof result === 'object' && ((result as any)[this.idKey] !== undefined || (result as any).id !== undefined)) {
					updatedPlain = result
				} else {
					updatedPlain = item
				}

				if (this.isEncryptionEnabled) {
					const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, updatedPlain)
					if (isPreEnc) {
						this.allData[index] = { ...this.allData[index], ...updatedPlain }
						if (this.searchIndex) {
							await this.indexPreEncryptedRows([this.allData[index]])
						}
					} else {
						let existingPlain: any = this.allData[index]
						const { rows: decRows, decrypted } = await this.decryptRows([this.allData[index]])
						if (decrypted && decRows && decRows.length > 0) {
							existingPlain = decRows[0]
						}
						const fullPlain = { ...existingPlain, ...updatedPlain }
						const [encryptedUpdated] = await this.encryptRows([fullPlain])
						this.allData[index] = encryptedUpdated
					}
				} else {
					this.allData[index] = { ...this.allData[index], ...updatedPlain }
				}
				this._filterDirty = true
				this._sortDirty = true
				await this.loadPageData()
			}

			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl, this.context)
			}
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}

	async delete(items: TRow[]): Promise<void> {
		if (!this.apiUrl) return
		if (!items || items.length === 0) return

		const ids = items.map(i => (i as Record<string, unknown>)[this.idKey] ?? (i as Record<string, unknown>).id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'DELETE',
			body: { id: ids },
			context: this.context
		})

		if (this.refreshOnMutation) {
			// Refresh data from server with cache disabled
			await this.refresh(true)
		} else {
			// Optimization: Remove deleted items locally instead of refetching
			const idsToDelete = new Set(ids)
			this.allData = this.allData.filter(row => !idsToDelete.has((row as any)[this.idKey]))
			this.loadPageData()

			// Clear the cache for this provider to prevent stale data on reload
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl, this.context)
			}
			// Also clear internal SSR cache for this key
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}
}
