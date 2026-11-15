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
	protected _isStreamingBatches: boolean = false
	protected _inFlightLoadMore: boolean = false
	protected _inFlightBatches: Map<number, Promise<void>> = new Map()
	protected _requestGeneration: number = 0
	protected _activeUrl: string = ""
	protected _abortController?: AbortController
	protected _knownIds: Set<string | number> = new Set()
	protected _loadedRowCount: number = 0
	protected _optimisticRowCountDelta: number = 0
	private _streamRefreshTimer?: ReturnType<typeof setTimeout>
	private _lastDataReceivedPromise: Promise<void> | null = null
	private _lastBatch1CallbackGen: number = -1
	private _suppressOnDemandWarn: boolean = false

	override setData(data: TRow[]): Promise<void> | void {
		this._optimisticRowCountDelta = 0
		this._inFlightBatches.clear()
		return super.setData(data)
	}

	protected override _assignAllData(data: TRow[], preserveDecryptedCache: boolean = false): void {
		super._assignAllData(data, preserveDecryptedCache)
		this._resetIndexTrackers(this.allData)
	}

	override set allData(data: TRow[]) {
		this._assignAllData(data, false)
	}

	override get allData(): TRow[] {
		return super.allData
	}

	protected _extractRowId(row: any): string | number | undefined {
		if (!row || typeof row !== 'object') return undefined
		const id = row[this.idKey] ?? row.id ?? row._id
		return id !== undefined && id !== null ? id : undefined
	}

	protected _resetIndexTrackers(rows?: TRow[]): void {
		this._knownIds.clear()
		this._loadedRowCount = 0
		this._isSparse = false
		if (!rows || rows.length === 0) return
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i]
			if (row === undefined) {
				this._isSparse = true
				continue
			}
			this._loadedRowCount++
			const id = this._extractRowId(row)
			if (id !== undefined) {
				this._knownIds.add(id)
			}
		}
	}

	protected override _countDefinedRows(): number {
		return this._loadedRowCount
	}

	protected _clearStreamRefreshTimer(): void {
		if (this._streamRefreshTimer !== undefined) {
			clearTimeout(this._streamRefreshTimer)
			this._streamRefreshTimer = undefined
		}
	}

	protected _scheduleStreamRefresh(reqGen: number): void {
		this._clearStreamRefreshTimer()
		this._streamRefreshTimer = setTimeout(() => {
			this._streamRefreshTimer = undefined
			if (reqGen !== this._requestGeneration) return
			if (this._filterDirty || this._sortDirty) {
				this.loadPageData()
			}
		}, 16)
	}

	protected _bumpRequestGeneration(nextUrl?: string): number {
		this._requestGeneration++
		this._batchGeneration++
		if (this._abortController) {
			this._abortController.abort()
		}
		this._abortController = typeof AbortController !== 'undefined' ? new AbortController() : undefined
		this._clearStreamRefreshTimer()
		this._activeUrl = nextUrl !== undefined ? nextUrl : this.apiUrl
		return this._requestGeneration
	}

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
		this.requestProvider.onDataReceived((data: any, generation?: number, url?: string) => {
			if (generation !== undefined && generation !== this._requestGeneration) {
				return
			}
			if (url !== undefined && this._activeUrl && url !== this._activeUrl) {
				return
			}
			if (this.batchLoad === 'onDemand' && this._inFlightBatches.size > 0) {
				return
			}
			if (data) {
				const reqGen = this._requestGeneration
				const batchGen = this._batchGeneration
				const expectedUrl = this._activeUrl
				const isStale = () =>
					reqGen !== this._requestGeneration ||
					batchGen !== this._batchGeneration ||
					Boolean(expectedUrl && this._activeUrl && expectedUrl !== this._activeUrl)
				const normalized = normalizeDataResult<TRow>(data)
				const rows = normalized ? normalized.rows : ((data.rows || data) as TRow[])
				const incomingRows = Array.isArray(rows) ? rows : []
				if (normalized?.rowCount !== undefined) {
					const adjustedTotal = Math.max(0, normalized.rowCount + this._optimisticRowCountDelta)
					this._expectedRowCount = adjustedTotal
					this.rowCount = adjustedTotal
				}
				this._lastDataReceivedPromise = (async () => {
					const isReplacingDataset = !this._isAccumulating && !(this.batchLoad === 'onDemand' && this.loadedBatches.size > 0)
					if (isReplacingDataset) {
						this.clearDecryptedCache()
					}
					const processed = await this._processIncomingRows(incomingRows, isStale)
					if (!processed || isStale()) return
					if (this._isAccumulating) {
						for (let i = 0; i < processed.length; i++) {
							const row = processed[i]
							const id = this._extractRowId(row)
							if (id !== undefined && this._knownIds.has(id)) {
								continue
							}
							if (id !== undefined) {
								this._knownIds.add(id)
							}
							this.allData.push(row)
							this._loadedRowCount++
						}
					} else if (this.batchLoad === 'onDemand' && this.loadedBatches.size > 0) {
						this._placeBatchRowsAt(processed, 0)
					} else {
						this._assignAllData([...processed], true)
					}
					this._lastBatch1CallbackGen = batchGen
					this._filterDirty = true
					this._sortDirty = true
					if (this._isStreamingBatches) {
						this._scheduleStreamRefresh(reqGen)
					} else {
						await this.loadPageData()
						if (isStale()) return
					}
					this.notify()
				})()
			}
		})
	}

	/** Encrypts or indexes incoming rows according to provider encryption settings. Returns null if request became stale. */
	protected async _processIncomingRows(incomingRows: TRow[], isStale: () => boolean): Promise<TRow[] | null> {
		let processed = incomingRows
		if (this.isEncryptionEnabled && incomingRows.length > 0) {
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, incomingRows)
			if (isPreEnc) {
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(incomingRows)
					if (isStale()) return null
				}
			} else if (this.encryption?.fields && this.encryption.fields.length > 0) {
				processed = await this.encryptRows(incomingRows)
				if (isStale()) return null
				if (this.encryption?.decryptedCache) {
					for (let j = 0; j < processed.length; j++) {
						this.cacheDecryptedRow(processed[j], incomingRows[j])
					}
				}
			}
		}
		if (isStale()) return null
		return processed
	}

	/** Places batch rows into `allData` at `targetIndex`, preserving sparse holes and updating row trackers. */
	protected _placeBatchRowsAt(processed: TRow[], targetIndex: number): void {
		if (processed.length === 0) return
		if (targetIndex > this.allData.length) {
			this._isSparse = true
		}
		if (this.allData.length < targetIndex + processed.length) {
			this.allData.length = targetIndex + processed.length
		}
		for (let i = 0; i < processed.length; i++) {
			const slot = targetIndex + i
			const prevRow = this.allData[slot]
			const nextRow = processed[i]
			const nextId = nextRow !== undefined ? this._extractRowId(nextRow) : undefined
			if (prevRow !== undefined) {
				const prevId = this._extractRowId(prevRow)
				if (prevRow !== nextRow) {
					this._decryptedRefCache.delete(prevRow as object)
					if (prevId !== undefined && prevId !== nextId) {
						this.invalidateDecryptedRow(prevId)
					}
				}
				if (prevId !== undefined) this._knownIds.delete(prevId)
				this._loadedRowCount = Math.max(0, this._loadedRowCount - 1)
			}
			this.allData[slot] = nextRow
			if (nextRow !== undefined) {
				this._loadedRowCount++
				if (nextId !== undefined) this._knownIds.add(nextId)
			}
		}
		this._filterDirty = true
		this._sortDirty = true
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
		const reqGen = this._requestGeneration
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
					skipDecryption: Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0)),
					_generation: reqGen,
					signal: this._abortController?.signal
				})
				if (reqGen !== this._requestGeneration) return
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
		const reqGen = this._bumpRequestGeneration()
		const batchGen = this._batchGeneration
		this._isAccumulating = false
		this._isStreamingBatches = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this._optimisticRowCountDelta = 0
		this.clearDecryptedCache()
		this.loading = true
		this.error = null
		this.notify()

		const disableCache = options?.disableCache ?? false
		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))

		// If batchSize is configured as a positive number:
		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._fetchBatched(reqGen, batchGen, disableCache, shouldSkipDecryption)
			return
		}

		const requestUrl = this.apiUrl
		const signal = this._abortController?.signal
		const fetcher = async (): Promise<any> => {
			const promise = this.requestProvider.registerRequest<any>(requestUrl, {
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache,
				skipDecryption: shouldSkipDecryption,
				_generation: reqGen,
				signal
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
				if (reqGen !== this._requestGeneration) return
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
						if (reqGen !== this._requestGeneration) return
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
					if (reqGen !== this._requestGeneration) return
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
				if (reqGen !== this._requestGeneration) return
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
				if (reqGen === this._requestGeneration) {
					this.initialLoad = false
					this.loading = false
					this.notify()
				}
			}
		}

		// 3. Non-SSR client: await request
		if (!this.SSR) {
			try {
				await this.requestProvider.registerRequest<any>(requestUrl, {
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache,
					skipDecryption: shouldSkipDecryption,
					_generation: reqGen,
					signal
				})
				if (reqGen !== this._requestGeneration) return
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
				if (reqGen === this._requestGeneration) {
					this.error = null
				}
			} catch (err) {
				if (reqGen === this._requestGeneration) {
					this.error = err
				}
			} finally {
				if (reqGen === this._requestGeneration) {
					this.initialLoad = false
					this.loading = false
					this.notify()
				}
			}
			return
		}

		// 4. SSR client-side fallback: await the request
		try {
			await fetcher()
			if (reqGen !== this._requestGeneration) return
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
		} catch (err) {
			if (reqGen === this._requestGeneration) {
				this.error = err
			}
		} finally {
			if (reqGen === this._requestGeneration) {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
		}
	}

	protected async _fetchBatched(reqGen: number, batchGen: number, disableCache: boolean, shouldSkipDecryption: boolean): Promise<void> {
		const batchSize = this.batchSize as number
		const key = `${this.contextKey}`
		const signal = this._abortController?.signal
		const requestUrl = this.apiUrl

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
				if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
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
						if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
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
					if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
					this.initialLoad = false
					this.loading = false
					this.notify()

					if (this.batchLoad !== 'onDemand' && this.allData.length < (this._expectedRowCount ?? this.rowCount) && normalized.rows.length >= batchSize) {
						this._streamRemainingBatches(reqGen, batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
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
					return this.requestProvider.registerRequest<any>(requestUrl, {
						query: { pageNumber: 1, pageSize: batchSize },
						deduplicate: this.deduplicate,
						context: this.context,
						disableCache,
						skipDecryption: shouldSkipDecryption,
						_generation: reqGen,
						signal
					})
				}, this.context)

				if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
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
				if (reqGen === this._requestGeneration && batchGen === this._batchGeneration) {
					this.initialLoad = false
					this.loading = false
					this.notify()
				}
			}
			return
		}

		// 3. Client: Fetch Batch 1
		let batch1Result: any
		try {
			batch1Result = await this.requestProvider.registerRequest<any>(requestUrl, {
				query: { pageNumber: 1, pageSize: batchSize },
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache,
				skipDecryption: shouldSkipDecryption,
				_generation: reqGen,
				signal
			})
			if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
			if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			this.error = null
		} catch (err) {
			if (reqGen === this._requestGeneration && batchGen === this._batchGeneration) {
				this.error = err
				this.initialLoad = false
				this.loading = false
				this.isBatchLoading = false
				this.notify()
			}
			return
		}

		if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return

		// Batch 1 is rendered! Set initial loading flags to false
		this.initialLoad = false
		this.loading = false
		const norm1 = normalizeDataResult<TRow>(batch1Result)
		const batch1Rows = norm1 ? norm1.rows : ((batch1Result?.rows || batch1Result) as TRow[]) || []
		if (this.batchLoad === 'onDemand' && this._lastBatch1CallbackGen !== batchGen) {
			if (norm1?.rowCount !== undefined) {
				const adjustedTotal = Math.max(0, norm1.rowCount + this._optimisticRowCountDelta)
				this._expectedRowCount = adjustedTotal
				this.rowCount = adjustedTotal
			}
			const processed1 = await this._processIncomingRows(
				Array.isArray(batch1Rows) ? batch1Rows : [],
				() => reqGen !== this._requestGeneration || batchGen !== this._batchGeneration
			)
			if (!processed1 || reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			if (this.loadedBatches.size > 0) {
				this._placeBatchRowsAt(processed1, 0)
			} else {
				this._assignAllData([...processed1], true)
			}
			this._filterDirty = true
			this._sortDirty = true
			await this.loadPageData()
			if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
		}
		this.loadedBatches.add(1)

		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: 1,
					rows: batch1Rows,
					totalLoaded: this._loadedRowCount,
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
			const loadedCount = this._loadedRowCount
			this.batchProgress = {
				loaded: loadedCount,
				total: expectedTotal,
				percent: expectedTotal > 0 ? Math.min(100, Math.round((loadedCount / expectedTotal) * 100)) : 100
			}
			this.notify()
			return
		}

		// 4. Stream remaining batches sequentially in background
		await this._streamRemainingBatches(reqGen, batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
	}

	protected async _streamRemainingBatches(
		reqGen: number,
		batchGen: number,
		batchSize: number,
		disableCache: boolean,
		shouldSkipDecryption: boolean,
		startPage: number = 2
	): Promise<void> {
		this.isBatchLoading = true
		this._isAccumulating = true
		this._isStreamingBatches = true
		const requestUrl = this.apiUrl
		const expectedTotal = this._expectedRowCount ?? this.rowCount
		this.batchProgress = {
			loaded: this._loadedRowCount,
			total: expectedTotal,
			percent: expectedTotal > 0 ? Math.min(99, Math.round((this._loadedRowCount / expectedTotal) * 100)) : 0
		}
		this.notify()

		let currentPageNumber = startPage
		while (
			this._isAccumulating &&
			this._isStreamingBatches &&
			reqGen === this._requestGeneration &&
			batchGen === this._batchGeneration &&
			this.allData.length < (this._expectedRowCount ?? this.rowCount)
		) {
			try {
				const batchRes = await this.requestProvider.registerRequest<any>(requestUrl, {
					query: { pageNumber: currentPageNumber, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache,
					skipDecryption: shouldSkipDecryption,
					_generation: reqGen,
					signal: this._abortController?.signal
				})
				if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
				if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
				const normBatch = normalizeDataResult<TRow>(batchRes)
				const batchRows = normBatch ? normBatch.rows : ((batchRes?.rows || batchRes) as TRow[]) || []
				this.loadedBatches.add(currentPageNumber)

				const currentExpected = this._expectedRowCount ?? this.rowCount
				if (this.onBatchLoaded) {
					try {
						this.onBatchLoaded({
							pageNumber: currentPageNumber,
							rows: batchRows,
							totalLoaded: this._loadedRowCount,
							rowCount: currentExpected
						})
					} catch (e) {
						console.error('[Katlux Providers] onBatchLoaded error:', e)
					}
				}

				this.batchProgress = {
					loaded: this._loadedRowCount,
					total: currentExpected,
					percent: currentExpected > 0 ? Math.min(100, Math.round((this._loadedRowCount / currentExpected) * 100)) : 100
				}
				this.notify()

				if (batchRows.length === 0 || batchRows.length < batchSize) {
					break
				}
				currentPageNumber++
			} catch (err) {
				if (reqGen === this._requestGeneration && batchGen === this._batchGeneration) {
					this._clearStreamRefreshTimer()
					this._isStreamingBatches = false
					this._isAccumulating = false
					this.isBatchLoading = false
					console.warn(`[Katlux Providers] Background batch ${currentPageNumber} failed:`, err)
					this.notify()
				}
				return
			}
		}

		if (reqGen === this._requestGeneration && batchGen === this._batchGeneration) {
			this._clearStreamRefreshTimer()
			this._isStreamingBatches = false
			this._isAccumulating = false
			if (this._filterDirty || this._sortDirty) {
				await this.loadPageData()
				if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			}
			const finalExpected = this._expectedRowCount ?? this.rowCount
			this.isBatchLoading = false
			this.batchProgress = {
				loaded: this._loadedRowCount,
				total: finalExpected,
				percent: 100
			}
			this.notify()
		}
	}

	override async loadBatch(batchNumber: number, options?: { skipPageLoad?: boolean }): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		if (this.loadedBatches.has(batchNumber)) return
		if (this._inFlightBatches.has(batchNumber)) {
			return this._inFlightBatches.get(batchNumber)
		}

		const reqGen = this._requestGeneration
		const batchGen = this._batchGeneration
		const requestUrl = this.apiUrl
		const batchSize = this.batchSize
		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
		const isStale = () => reqGen !== this._requestGeneration || batchGen !== this._batchGeneration

		// Register in _inFlightBatches synchronously before registerRequest so any synchronous
		// onDataReceived invocation in mocks sees the active batch guard.
		let resolveBatch!: () => void
		let rejectBatch!: (err: unknown) => void
		const loadPromise = new Promise<void>((res, rej) => {
			resolveBatch = res
			rejectBatch = rej
		})
		this._inFlightBatches.set(batchNumber, loadPromise)

			; (async () => {
				this.isBatchLoading = true
				try {
					const batchRes = await this.requestProvider.registerRequest<any>(requestUrl, {
						query: { pageNumber: batchNumber, pageSize: batchSize },
						deduplicate: this.deduplicate,
						context: this.context,
						disableCache: false,
						skipDecryption: shouldSkipDecryption,
						_generation: reqGen,
						sideChannel: true,
						signal: this._abortController?.signal
					})

					if (isStale()) return

					const normBatch = normalizeDataResult<TRow>(batchRes)
					if (normBatch?.rowCount !== undefined) {
						const adjustedTotal = Math.max(0, normBatch.rowCount + this._optimisticRowCountDelta)
						this._expectedRowCount = adjustedTotal
						this.rowCount = adjustedTotal
					}
					const incomingRows = normBatch ? normBatch.rows : ((batchRes?.rows || batchRes) as TRow[]) || []
					const rawRows = Array.isArray(incomingRows) ? incomingRows : []

					const processedRows = await this._processIncomingRows(rawRows, isStale)
					if (!processedRows || isStale()) return

					const targetIndex = (batchNumber - 1) * batchSize
					this._placeBatchRowsAt(processedRows, targetIndex)

					this.loadedBatches.add(batchNumber)
					this._filterDirty = true
					this._sortDirty = true
					if (!options?.skipPageLoad) {
						await this.loadPageData()
						if (isStale()) return
					}

					const loadedCount = this._loadedRowCount
					if (this.onBatchLoaded) {
						try {
							this.onBatchLoaded({
								pageNumber: batchNumber,
								rows: rawRows,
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
					if (!isStale()) {
						console.warn(`[Katlux Providers] On-demand batch ${batchNumber} failed:`, err)
						this.error = err
						this.notify()
					}
					throw err
				} finally {
					if (!isStale()) {
						this._inFlightBatches.delete(batchNumber)
						this.isBatchLoading = this._inFlightBatches.size > 0
						this.notify()
					}
				}
			})().then(resolveBatch, rejectBatch)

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

	async ingestAllBatches(options?: { skipPageLoad?: boolean }): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		const total = this._expectedRowCount ?? this.rowCount
		if (total <= 0) return
		const totalBatches = Math.ceil(total / this.batchSize)
		let ingestedAny = false
		for (let b = 1; b <= totalBatches; b++) {
			if (!this.loadedBatches.has(b)) {
				await this.loadBatch(b, { skipPageLoad: true })
				ingestedAny = true
			}
		}
		if (ingestedAny && !options?.skipPageLoad) {
			await this.loadPageData()
		}
	}

	override async setFilter(filter: IDataFilter | null, immediate: boolean = false): Promise<void> {
		if (
			immediate &&
			this.batchLoad === 'onDemand' &&
			this.hasMissingBatches() &&
			filter &&
			filter.active !== false
		) {
			if (this.onDemandFilterPolicy === 'ingestAll') {
				console.warn(
					'[Katlux Providers] Client-side filter applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches({ skipPageLoad: true })
			} else {
				console.warn(
					'[Katlux Providers] Client-side filter applied while on-demand batches are partially loaded. Some matching records may not be in memory.'
				)
			}
		}
		this._suppressOnDemandWarn = immediate
		try {
			const res = super.setFilter(filter, immediate)
			if (res instanceof Promise) await res
		} finally {
			this._suppressOnDemandWarn = false
		}
	}

	override async setSortList(sortList: IDataSort[], immediate: boolean = false): Promise<void> {
		if (
			immediate &&
			this.batchLoad === 'onDemand' &&
			this.hasMissingBatches() &&
			sortList &&
			sortList.length > 0
		) {
			if (this.onDemandFilterPolicy === 'ingestAll') {
				console.warn(
					'[Katlux Providers] Client-side sort applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches({ skipPageLoad: true })
			} else {
				console.warn(
					'[Katlux Providers] Client-side sort applied while on-demand batches are partially loaded. Some matching records may not be in memory.'
				)
			}
		}
		this._suppressOnDemandWarn = immediate
		try {
			const res = super.setSortList(sortList, immediate)
			if (res instanceof Promise) await res
		} finally {
			this._suppressOnDemandWarn = false
		}
	}

	override async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this._suppressOnDemandWarn && this.batchLoad === 'onDemand' && this.hasMissingBatches() && this._inFlightBatches.size === 0) {
			const hasActiveFilter = Boolean(this.filter && this.filter.active !== false)
			const hasActiveSort = Boolean(this.sortList && this.sortList.length > 0)
			if (hasActiveFilter || hasActiveSort) {
				if (this.onDemandFilterPolicy === 'ingestAll') {
					console.warn(
						'[Katlux Providers] Filter or sort applied with partial on-demand batches. Ingesting all remaining batches in background to ensure accurate client-side results.'
					)
					await this.ingestAllBatches({ skipPageLoad: true })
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
		const prevUrl = this.apiUrl
		const urlChanged = url !== prevUrl
		const urlSwitched = Boolean(prevUrl) && urlChanged
		const reqGen = this._bumpRequestGeneration(url)
		this._isAccumulating = false
		this._isStreamingBatches = false
		this.isBatchLoading = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.apiUrl = url
		if (!this.contextKey) {
			this.setContextKey(url)
		}
		if (urlSwitched) {
			this.clearDecryptedCache()
			this._optimisticRowCountDelta = 0
			this._expectedRowCount = undefined
			this.rowCount = 0
			this.allData = []
			this.filteredData = []
			this._rowMap = []
			this.pageData = []
			this._currentPage = 1
			this._filterDirty = true
			this._sortDirty = true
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
				if (reqGen !== this._requestGeneration) return
				const normalized = normalizeDataResult(ssrData)
				if (normalized) {
					this.allData = [...normalized.rows]
					this._filterDirty = true
					this._sortDirty = true
					if (normalized.rowCount !== undefined) {
						this._expectedRowCount = normalized.rowCount
						this.rowCount = normalized.rowCount
					}
					await this.loadPageData()
					if (reqGen !== this._requestGeneration) return
					this.initialLoad = false
					this.loading = false
					this.notify()
					return
				}
			}
		}

		if (urlSwitched || this.allData.length === 0) {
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
					if (this.encryption?.decryptedCache) {
						await this.populateDecryptedCache([newItem])
					}
				} else {
					const plainBeforeEncrypt = { ...newItem }
					const encryptedRows = await this.encryptRows([newItem])
					newItem = encryptedRows[0]
					if (this.encryption?.decryptedCache) {
						this.cacheDecryptedRow(newItem, plainBeforeEncrypt)
					}
				}
			}

			const newId = this._extractRowId(newItem)
			if (newId !== undefined) {
				this._knownIds.add(newId)
			}

			this._optimisticRowCountDelta += 1
			if (
				this.batchLoad === 'onDemand' &&
				(this._isSparse || (this._expectedRowCount !== undefined && this._expectedRowCount > this.allData.length))
			) {
				const prevExpected = this._expectedRowCount ?? this.allData.length
				const appendIndex = Math.max(prevExpected, this.allData.length)
				if (appendIndex > this.allData.length) {
					this._isSparse = true
				}
				this.allData[appendIndex] = newItem
				this._loadedRowCount++
				this._expectedRowCount = prevExpected + 1
				this.rowCount = this._expectedRowCount
			} else {
				this.allData.push(newItem)
				this._loadedRowCount++
				if (this._expectedRowCount !== undefined) {
					this._expectedRowCount++
					this.rowCount = Math.max(this._expectedRowCount, this._loadedRowCount)
				} else {
					this.rowCount = this._loadedRowCount
				}
			}

			this._filterDirty = true
			this._sortDirty = true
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
			const targetId = this._extractRowId(item)
			const index = this.allData.findIndex(
				row => row !== undefined && row !== null && this._extractRowId(row) === targetId
			)
			if (index !== -1) {
				const existingRow = this.allData[index]
				let updatedPlain: any
				if (result && typeof result === 'object' && 'item' in result) {
					updatedPlain = (result as { item: TRow }).item
				} else if (result && typeof result === 'object' && this._extractRowId(result) !== undefined) {
					updatedPlain = result
				} else {
					updatedPlain = item
				}

				if (this.isEncryptionEnabled) {
					const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, updatedPlain)
					if (isPreEnc) {
						this.invalidateDecryptedRow(existingRow)
						if (targetId !== undefined) this.invalidateDecryptedRow(targetId)
						const merged = { ...existingRow, ...updatedPlain }
						this.allData[index] = merged
						if (this.searchIndex) {
							await this.indexPreEncryptedRows([merged])
						}
						if (this.encryption?.decryptedCache) {
							await this.populateDecryptedCache([merged])
						}
					} else {
						let existingPlain: any = this.getDecryptedRow(existingRow)
						if (!existingPlain) {
							existingPlain = existingRow
							const { rows: decRows, decrypted } = await this.decryptRows([existingRow])
							if (decrypted && decRows && decRows.length > 0) {
								existingPlain = decRows[0]
							}
						}
						const fullPlain = { ...existingPlain, ...updatedPlain }
						const [encryptedUpdated] = await this.encryptRows([fullPlain])
						this.invalidateDecryptedRow(existingRow)
						if (targetId !== undefined) this.invalidateDecryptedRow(targetId)
						this.allData[index] = encryptedUpdated
						if (this.encryption?.decryptedCache) {
							this.cacheDecryptedRow(encryptedUpdated, fullPlain)
						}
					}
				} else {
					this.allData[index] = { ...existingRow, ...updatedPlain }
				}
				this._filterDirty = true
				this._sortDirty = true
				await this.loadPageData()
			} else if (targetId !== undefined) {
				this.invalidateDecryptedRow(targetId)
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

		const ids = items
			.map(i => this._extractRowId(i))
			.filter((id): id is string | number => id !== undefined)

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
			let deletedCount = 0

			if (this.batchLoad === 'onDemand') {
				for (let i = 0; i < this.allData.length; i++) {
					const row = this.allData[i]
					if (row === undefined || row === null) continue
					const rowId = this._extractRowId(row)
					if (rowId !== undefined && idsToDelete.has(rowId)) {
						this.invalidateDecryptedRow(row)
						this._knownIds.delete(rowId)
						this.allData[i] = undefined as any
						this._loadedRowCount = Math.max(0, this._loadedRowCount - 1)
						this._isSparse = true
						deletedCount++
					}
				}
			} else {
				const remaining: TRow[] = []
				for (let i = 0; i < this.allData.length; i++) {
					const row = this.allData[i]
					if (row === undefined || row === null) {
						if (this._isSparse) remaining.push(row)
						continue
					}
					const rowId = this._extractRowId(row)
					if (rowId !== undefined && idsToDelete.has(rowId)) {
						this.invalidateDecryptedRow(row)
						this._knownIds.delete(rowId)
						deletedCount++
					} else {
						remaining.push(row)
					}
				}
				const prevSparse = this._isSparse
				this._assignAllData(remaining, true)
				if (prevSparse) this._isSparse = true
			}
			for (const id of idsToDelete) {
				this.invalidateDecryptedRow(id)
			}

			if (deletedCount > 0) {
				this._optimisticRowCountDelta -= deletedCount
				if (this._expectedRowCount !== undefined) {
					this._expectedRowCount = Math.max(0, this._expectedRowCount - deletedCount)
				}
			}
			this._filterDirty = true
			this._sortDirty = true
			await this.loadPageData()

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
