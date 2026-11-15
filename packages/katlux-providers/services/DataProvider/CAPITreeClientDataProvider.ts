import type { TDataRow, IDataResult, ITreeDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy, IDataFilter, IDataSort } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { getCipherProvider, isDataEncrypted, buildEncryptionContext, clearCachedCipherProvider } from './encryptionHelpers'
import { RequestProvider } from '../RequestProvider/RequestProvider'
import { getSSRData, fetchWithSSR, clearSSRData } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'

export class CAPITreeClientDataProvider<TRow extends TDataRow = TDataRow> extends CTreeClientDataProvider<TRow> implements AAPIDataProvider {

	apiUrl: string = ""
	contextKey: string = ""
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined
	protected _isAccumulating: boolean = false
	protected _inFlightBatches: Map<number, Promise<void>> = new Map()
	private _lastDataReceivedPromise: Promise<void> | null = null
	private _lastBatch1CallbackGen: number = -1

	constructor(options?: ITreeDataProviderOptions) {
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

		this.requestProvider.onDataReceived((data: any) => {
			if (this.batchLoad === 'onDemand' && this._inFlightBatches.size > 0) {
				return
			}
			if (data) {
				const batchGen = this._batchGeneration
				const normalized = normalizeDataResult(data)
				const rows = normalized ? normalized.rows : (data.rows || data)
				const incomingRows = Array.isArray(rows) ? rows : []
				if (normalized?.rowCount !== undefined) {
					this._expectedRowCount = normalized.rowCount
					this.rowCount = normalized.rowCount
				}
				this._lastDataReceivedPromise = (async () => {
					const isAppend = this._isAccumulating || (this.batchLoad === 'onDemand' && this.loadedBatches.size > 0)
					if (!isAppend) {
						this.clearDecryptedCache()
					}
					const processed = await this._processIncomingTreeRows(incomingRows, () => batchGen !== this._batchGeneration)
					if (!processed || batchGen !== this._batchGeneration) return
					if (isAppend) {
						this._mergeTreeRows(processed)
					} else {
						this._applyTreeData(processed, true)
					}
					this._lastBatch1CallbackGen = batchGen
					await this.loadPageData()
				})()
			}
		})
	}

	/** Encrypts or indexes incoming tree rows when field encryption is enabled. Returns null if stale. */
	protected async _processIncomingTreeRows(incomingRows: TRow[], isStale: () => boolean): Promise<TRow[] | null> {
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
						const id = (incomingRows[j] as any)?.[this.idKey] ?? (incomingRows[j] as any)?.id
						if (id !== undefined && id !== null) {
							this._decryptedNodeMap.set(id, incomingRows[j])
						}
					}
				}
			}
		}
		return processed
	}

	/** Deduplicates incoming tree rows by idKey and appends them to the existing tree buffer. */
	protected _mergeTreeRows(rows: TRow[]): void {
		const idKey = this.idKey || 'id'
		const existingIds = new Set(
			this.allData
				.map(r => (r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined))
				.filter(id => id !== undefined && id !== null)
		)
		const uniqueIncoming = existingIds.size > 0
			? rows.filter((r: any) => {
				const id = r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined
				return id === undefined || id === null || !existingIds.has(id)
			})
			: rows
		if (uniqueIncoming.length > 0) {
			this._applyTreeData([...this.allData, ...uniqueIncoming], true)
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
		this.requestProvider.cacheKey = key
		if (this.cacheStrategy) this.requestProvider.setCacheProvider(this.cacheStrategy)
		if (this.cacheLifetime) this.requestProvider.setCacheLifetime(this.cacheLifetime)
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.refreshData({ disableCache: hardRefresh })
	}

	override async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		this.clearDecryptedCache()
		this.invalidateStaticCache()
		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._initialFetch(options?.disableCache ?? false)
			return
		}
		// If no lastUrl yet (initial load), run the full SSR-aware fetch path
		if (!this.requestProvider.hasLastUrl()) {
			await this._initialFetch(options?.disableCache ?? false)
			return
		}
		// Subsequent refreshes: delegate to RequestProvider
		this.loading = true
		this.error = null
		try {
			await this.requestProvider.refresh(options?.disableCache ?? false)
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
		} catch (err) {
			this.error = err
			throw err
		} finally {
			this.loading = false
			this.notify()
		}
	}

	private async _initialFetch(disableCache: boolean = false): Promise<void> {
		const batchGen = ++this._batchGeneration
		this._isAccumulating = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.clearDecryptedCache()
		this.invalidateStaticCache()

		if (!this.SSR && typeof window === 'undefined') return

		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))

		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._fetchBatchedTree(batchGen, disableCache, shouldSkipDecryption)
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
				const normalized = normalizeDataResult(result)
				if (normalized) {
					let rows = normalized.rows
					if (this.isEncryptionEnabled && rows.length > 0) {
						const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
						if (!isPreEnc && this.encryption?.fields && this.encryption.fields.length > 0) {
							rows = await this.encryptRows(rows)
						}
					}
					this._applyTreeData(rows)
					this.loadedBatches.add(1)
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
				const normalized = normalizeDataResult(result)
				if (normalized) {
					this._applyTreeData(normalized.rows)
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

	protected async _fetchBatchedTree(batchGen: number, disableCache: boolean, shouldSkipDecryption: boolean): Promise<void> {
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
						if (!isPreEnc && this.encryption?.fields && this.encryption.fields.length > 0) {
							rows = await this.encryptRows(rows)
						}
					}
					this._applyTreeData(rows)
					this.loadedBatches.add(1)
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()

					if (this.batchLoad !== 'onDemand' && this.allData.length < this.rowCount && normalized.rows.length >= batchSize) {
						this._streamRemainingTreeBatches(batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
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

				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					this._applyTreeData(normalized.rows)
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
		if (this.batchLoad === 'onDemand' && this._lastBatch1CallbackGen !== batchGen) {
			if (norm1?.rowCount !== undefined) {
				this._expectedRowCount = norm1.rowCount
				this.rowCount = norm1.rowCount
			}
			const processed1 = await this._processIncomingTreeRows(
				Array.isArray(batch1Rows) ? batch1Rows : [],
				() => batchGen !== this._batchGeneration
			)
			if (!processed1 || batchGen !== this._batchGeneration) return
			if (this.loadedBatches.size > 0) {
				this._mergeTreeRows(processed1)
			} else {
				this._applyTreeData(processed1)
			}
			await this.loadPageData()
			if (batchGen !== this._batchGeneration) return
		}
		this.loadedBatches.add(1)

		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: 1,
					rows: batch1Rows,
					totalLoaded: this.allData.length,
					rowCount: this.rowCount
				})
			} catch (e) {
				console.error('[Katlux Providers] onBatchLoaded error:', e)
			}
		}

		// Check if everything is loaded or onDemand
		const totalExpected = this._expectedRowCount ?? this.rowCount
		if (this.allData.length >= totalExpected || batch1Rows.length < batchSize || this.batchLoad === 'onDemand') {
			this.isBatchLoading = false
			this.batchProgress = {
				loaded: this.allData.length,
				total: totalExpected,
				percent: Math.min(100, Math.round((this.allData.length / totalExpected) * 100))
			}
			this.notify()
			return
		}

		// 4. Stream remaining batches sequentially in background
		await this._streamRemainingTreeBatches(batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
	}

	protected async _streamRemainingTreeBatches(
		batchGen: number,
		batchSize: number,
		disableCache: boolean,
		shouldSkipDecryption: boolean,
		startPage: number = 2
	): Promise<void> {
		const totalExpected = this._expectedRowCount ?? this.rowCount
		this.isBatchLoading = true
		this._isAccumulating = true
		this.batchProgress = {
			loaded: this.allData.length,
			total: totalExpected,
			percent: Math.min(99, Math.round((this.allData.length / totalExpected) * 100))
		}
		this.notify()

		let currentPageNumber = startPage
		while (
			this._isAccumulating &&
			batchGen === this._batchGeneration &&
			this.allData.length < totalExpected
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

				if (this.onBatchLoaded) {
					try {
						this.onBatchLoaded({
							pageNumber: currentPageNumber,
							rows: batchRows,
							totalLoaded: this.allData.length,
							rowCount: totalExpected
						})
					} catch (e) {
						console.error('[Katlux Providers] onBatchLoaded error:', e)
					}
				}

				this.batchProgress = {
					loaded: this.allData.length,
					total: totalExpected,
					percent: Math.min(100, Math.round((this.allData.length / totalExpected) * 100))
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
			this.isBatchLoading = false
			this._isAccumulating = false
			this.batchProgress = {
				loaded: this.allData.length,
				total: totalExpected,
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
		const isStale = () => batchGen !== this._batchGeneration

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
					const batchRes = await this.requestProvider.registerRequest<any>(this.apiUrl, {
						query: { pageNumber: batchNumber, pageSize: batchSize },
						deduplicate: this.deduplicate,
						context: this.context,
						disableCache: false,
						skipDecryption: shouldSkipDecryption,
						sideChannel: true
					})

					if (isStale()) return

					const normBatch = normalizeDataResult<TRow>(batchRes)
					if (normBatch?.rowCount !== undefined) {
						this._expectedRowCount = normBatch.rowCount
						this.rowCount = normBatch.rowCount
					}
					const incomingRows = normBatch ? normBatch.rows : ((batchRes?.rows || batchRes) as TRow[]) || []
					const rawRows = Array.isArray(incomingRows) ? incomingRows : []

					const processedRows = await this._processIncomingTreeRows(rawRows, isStale)
					if (!processedRows || isStale()) return

					this._mergeTreeRows(processedRows)

					this.loadedBatches.add(batchNumber)
					this._filterDirty = true
					this._sortDirty = true
					await super.loadPageData()
					if (isStale()) return

					const totalExpected = this._expectedRowCount ?? this.rowCount
					if (this.onBatchLoaded) {
						try {
							this.onBatchLoaded({
								pageNumber: batchNumber,
								rows: rawRows,
								totalLoaded: this.allData.length,
								rowCount: totalExpected
							})
						} catch (e) {
							console.error('[Katlux Providers] onBatchLoaded error:', e)
						}
					}

					this.batchProgress = {
						loaded: this.allData.length,
						total: totalExpected,
						percent: Math.min(100, Math.round((this.allData.length / totalExpected) * 100))
					}
					this.notify()
				} catch (err) {
					if (!isStale()) {
						console.warn(`[Katlux Providers] On-demand tree batch ${batchNumber} failed:`, err)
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
					'[Katlux Providers] Client-side filter applied with partial on-demand tree batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches()
			} else {
				console.warn(
					'[Katlux Providers] Client-side filter applied while on-demand tree batches are partially loaded. Some matching records may not be in memory.'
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
					'[Katlux Providers] Client-side sort applied with partial on-demand tree batches. Ingesting all remaining batches in background to ensure accurate results.'
				)
				await this.ingestAllBatches()
			} else {
				console.warn(
					'[Katlux Providers] Client-side sort applied while on-demand tree batches are partially loaded. Some matching records may not be in memory.'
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
						'[Katlux Providers] Filter or sort applied with partial on-demand tree batches. Ingesting all remaining batches in background to ensure accurate results.'
					)
					await this.ingestAllBatches()
				} else {
					console.warn(
						'[Katlux Providers] Client-side filter or sort applied while on-demand tree batches are partially loaded. Some matching records may not be in memory.'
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
		this._batchGeneration++
		this._isAccumulating = false
		this.isBatchLoading = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.apiUrl = url
		if (!this.contextKey) {
			this.setContextKey(url)
		}
		if (urlSwitched) {
			this.clearDecryptedCache()
			this.invalidateStaticCache()
			this._expectedRowCount = undefined
			this.rowCount = 0
			this.allData = []
			this.filteredData = []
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
				const normalized = normalizeDataResult(ssrData)
				if (normalized) {
					this._applyTreeData(normalized.rows)
					await this.loadPageData()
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

		// Use RequestProvider for the create request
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
			} else if (result && typeof result === 'object' && ((result as any)[this.idKey] !== undefined || (result as any).id !== undefined)) {
				newItem = result
			} else {
				newItem = item
			}

			if (this.isEncryptionEnabled) {
				const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, newItem)
				if (isPreEnc) {
					if (this.searchIndex) {
						await this.indexPreEncryptedRows([newItem])
					}
					if (this.encryption?.decryptedCache) {
						await this.populateDecryptedCache([newItem])
						const dec = this.getDecryptedRow(newItem)
						const newId = (newItem as any)[this.idKey] ?? (newItem as any).id ?? (newItem as any)._id
						if (dec && newId !== undefined && newId !== null) {
							this._decryptedNodeMap.set(newId, dec)
						}
					}
				} else {
					const plainBeforeEncrypt = { ...newItem }
					const encryptedRows = await this.encryptRows([newItem])
					newItem = encryptedRows[0]
					if (this.encryption?.decryptedCache) {
						this.cacheDecryptedRow(newItem, plainBeforeEncrypt)
						const newId = (newItem as any)[this.idKey] ?? (newItem as any).id ?? (newItem as any)._id
						if (newId !== undefined && newId !== null) {
							this._decryptedNodeMap.set(newId, plainBeforeEncrypt)
						}
					}
				}
			}

			this.allData.push(newItem)
			this.rowCount = this.allData.length
			this.invalidateStaticCache()
			await this.loadPageData()

			// Clear cache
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

		// Use RequestProvider for the update request
		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			const targetId = (item as any)[this.idKey] ?? (item as any).id ?? (item as any)._id
			const index = this.allData.findIndex(row => {
				const rowId = (row as any)?.[this.idKey] ?? (row as any)?.id ?? (row as any)?._id
				return rowId === targetId
			})
			if (index !== -1) {
				const existingRow = this.allData[index]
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
						this.invalidateDecryptedRow(existingRow)
						if (targetId !== undefined) this.invalidateDecryptedRow(targetId)
						const merged = { ...existingRow, ...updatedPlain }
						this.allData[index] = merged
						if (this.searchIndex) {
							await this.indexPreEncryptedRows([merged])
						}
						if (this.encryption?.decryptedCache) {
							await this.populateDecryptedCache([merged])
							const dec = this.getDecryptedRow(merged)
							if (dec && targetId !== undefined && targetId !== null) {
								this._decryptedNodeMap.set(targetId, dec)
							}
						}
					} else {
						let existingPlain: any = this.getDecryptedRow(existingRow) || (targetId !== undefined ? this._decryptedNodeMap.get(targetId) : undefined)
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
							if (targetId !== undefined && targetId !== null) {
								this._decryptedNodeMap.set(targetId, fullPlain)
							}
						}
					}
				} else {
					this.allData[index] = { ...existingRow, ...updatedPlain }
				}
				this.invalidateStaticCache()
				this._filterDirty = true
				this._sortDirty = true
				await this.loadPageData()
			} else if (targetId !== undefined) {
				this.invalidateDecryptedRow(targetId)
			}

			// Clear cache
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
			.map(i => (i as Record<string, unknown>)[this.idKey] ?? (i as Record<string, unknown>).id ?? (i as Record<string, unknown>)._id)
			.filter((id): id is string | number => id !== undefined && id !== null)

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
			const remaining: TRow[] = []
			let deletedCount = 0
			for (const row of this.allData) {
				const rowId = (row as any)?.[this.idKey] ?? (row as any)?.id ?? (row as any)?._id
				if (rowId !== undefined && idsToDelete.has(rowId)) {
					this.invalidateDecryptedRow(row)
					deletedCount++
				} else {
					remaining.push(row)
				}
			}
			for (const id of idsToDelete) {
				this.invalidateDecryptedRow(id)
			}
			this._assignAllData(remaining, true)
			if (deletedCount > 0 && this._expectedRowCount !== undefined) {
				this._expectedRowCount = Math.max(0, this._expectedRowCount - deletedCount)
			}
			this.invalidateStaticCache()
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
