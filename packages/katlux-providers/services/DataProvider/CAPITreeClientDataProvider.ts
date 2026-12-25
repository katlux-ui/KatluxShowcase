import type { TDataRow, ITreeDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy, IDataFilter, IDataSort } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'
import { getSSRData, fetchWithSSR, clearSSRData } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import {
	decryptSsrPayloadIfNeeded,
	prepareCreatedMutationRow,
	prepareIncomingEncryptedRows,
	prepareUpdatedMutationRow
} from './dataProviderHelpers/encryptionBatchHelpers'
import {
	applyOnDemandPolicy,
	computeBatchProgress,
	computeMissingBatchNumbers,
	emitBatchLoaded
} from './dataProviderHelpers/paginationBatchHelpers'

export class CAPITreeClientDataProvider<TRow = TDataRow> extends CTreeClientDataProvider<TRow> implements AAPIDataProvider<TRow> {

	apiUrl: string = ''
	contextKey: string = ''
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined
	protected _isAccumulating: boolean = false
	protected _isStreamingBatches: boolean = false
	protected _streamRefreshTimer?: ReturnType<typeof setTimeout>
	protected _inFlightBatches: Map<number, Promise<void>> = new Map()
	protected _requestGeneration: number = 0
	protected _activeUrl: string = ''
	protected _abortController?: AbortController
	private _lastDataReceivedPromise: Promise<void> | null = null
	private _lastBatch1CallbackGen: number = -1

	protected _clearStreamRefreshTimer(): void {
		if (this._streamRefreshTimer !== undefined) {
			clearTimeout(this._streamRefreshTimer)
			this._streamRefreshTimer = undefined
		}
	}

	protected _scheduleStreamRefresh(reqGen: number): void {
		if (this._streamRefreshTimer !== undefined) return
		this._streamRefreshTimer = setTimeout(() => {
			this._streamRefreshTimer = undefined
			if (reqGen !== this._requestGeneration) return
			if (this._filterDirty || this._sortDirty) {
				this.loadPageData()
			}
		}, 16)
	}

	protected override _getApiUrl(): string | undefined {
		return this.apiUrl || undefined
	}

	override setData(data: TRow[]): Promise<void> | void {
		this._bumpRequestGeneration()
		this._isAccumulating = false
		this._isStreamingBatches = false
		this._inFlightBatches.clear()
		return super.setData(data)
	}

	protected _bumpRequestGeneration(nextUrl?: string): number {
		this._requestGeneration++
		this._batchGeneration++
		if (this._abortController) {
			this._abortController.abort()
		}
		this._abortController = typeof AbortController !== 'undefined' ? new AbortController() : undefined
		this._clearStreamRefreshTimer()
		this._isStreamingBatches = false
		this._activeUrl = nextUrl !== undefined ? nextUrl : this.apiUrl
		return this._requestGeneration
	}

	private _shouldSkipDecryption(): boolean {
		return Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
	}

	private async _clearMutationCaches(): Promise<void> {
		if (this.requestProvider.cacheProvider) {
			await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl, this.context)
		}
		if (this.contextKey) {
			clearSSRData(this.contextKey, this.context)
		}
	}

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.apiUrl) this.apiUrl = options.apiUrl
		const optUrl = (options as (ITreeDataProviderOptions & { url?: string }) | undefined)?.url
		if (optUrl) this.apiUrl = optUrl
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
		if (options?.onDemandFilterPolicy) this.onDemandFilterPolicy = options.onDemandFilterPolicy
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}

		if (this.apiUrl) this._activeUrl = this.apiUrl

		this.requestProvider.onDataReceived((data: unknown, generation?: number, url?: string) => {
			if (generation !== undefined && generation !== this._requestGeneration) return
			if (url !== undefined && this._activeUrl && url !== this._activeUrl) return
			if (this.batchLoad === 'onDemand' && this._inFlightBatches.size > 0) return
			if (!data) return
			const reqGen = this._requestGeneration
			const batchGen = this._batchGeneration
			const expectedUrl = this._activeUrl
			const isStale = () =>
				reqGen !== this._requestGeneration ||
				batchGen !== this._batchGeneration ||
				Boolean(expectedUrl && this._activeUrl && expectedUrl !== this._activeUrl)
			const normalized = normalizeDataResult<TRow>(data)
			const incomingRows = normalized ? normalized.rows : (Array.isArray(data) ? (data as TRow[]) : [])
			const safeRows = Array.isArray(incomingRows) ? incomingRows : []
			if (normalized?.rowCount !== undefined) {
				this._expectedRowCount = normalized.rowCount
				if (!this.filter || this.filter.active === false) {
					this.rowCount = normalized.rowCount
				}
			}
			this._lastDataReceivedPromise = (async () => {
				const isAppend = this._isAccumulating || (this.batchLoad === 'onDemand' && this.loadedBatches.size > 0)
				if (!isAppend) this.clearDecryptedCache()
				const processed = await this._processIncomingTreeRows(safeRows, isStale)
				if (!processed || isStale()) return
				if (isAppend) this._mergeTreeRows(processed)
				else this._applyTreeData(processed, true)
				this._lastBatch1CallbackGen = batchGen
				if (this._isStreamingBatches) {
					this._scheduleStreamRefresh(reqGen)
				} else {
					await this.loadPageData()
					if (isStale()) return
				}
			})()
		})
	}

	/** Encrypts or indexes incoming tree rows when field encryption is enabled. Returns null if stale. */
	protected async _processIncomingTreeRows(incomingRows: TRow[], isStale: () => boolean): Promise<TRow[] | null> {
		const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), incomingRows, {
			populateCache: true,
			decryptedNodeMap: this._decryptedNodeMap,
			requireConfiguredFields: true,
			isStale
		})
		if (!res.stale && !res.preEncrypted && this.isEncryptionEnabled && this.encryption?.decryptedCache) {
			for (let j = 0; j < res.rows.length; j++) {
				const rec = incomingRows[j] as Record<string, unknown> | null | undefined
				const id = rec?.[this.idKey] ?? rec?.id
				if (typeof id === 'string' || typeof id === 'number') this._decryptedNodeMap.set(id, incomingRows[j])
			}
		}
		return res.stale ? null : res.rows
	}

	/** Deduplicates incoming tree rows by idKey and appends them to the existing tree buffer. */
	protected _mergeTreeRows(rows: TRow[]): void {
		this._appendUniqueTreeRows(rows)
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
		await this._initialFetch(options?.disableCache ?? false)
	}

	private async _tryHydrateTreeFromSsr(shouldSkipDecryption: boolean): Promise<{ hydrated: boolean; rowCountInBatch?: number }> {
		if (!this.contextKey || !this.initialLoad) return { hydrated: false }
		const raw = getSSRData<unknown>(`${this.contextKey}`, this.context)
		if (!raw) return { hydrated: false }

		const result = await decryptSsrPayloadIfNeeded(raw, this.encryption, this.apiUrl, this.idKey, shouldSkipDecryption)
		const normalized = normalizeDataResult<TRow>(result)
		if (!normalized) return { hydrated: false }

		const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), normalized.rows, {
			requireConfiguredFields: true,
			populateCache: true,
			decryptedNodeMap: this._decryptedNodeMap
		})
		this._expectedRowCount = normalized.rowCount ?? res.rows.length
		this._applyTreeData(res.rows, Boolean(this.isEncryptionEnabled && this.encryption?.decryptedCache))
		this.loadedBatches.add(1)
		await this.loadPageData()
		this.initialLoad = false
		this.loading = false
		this.notify()
		return { hydrated: true, rowCountInBatch: normalized.rows.length }
	}

	private async _initialFetch(disableCache: boolean = false): Promise<void> {
		const reqGen = this._bumpRequestGeneration()
		const batchGen = this._batchGeneration
		this._isAccumulating = false
		this._isStreamingBatches = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.clearDecryptedCache()
		this.invalidateStaticCache()

		if (!this.SSR && typeof window === 'undefined') return
		this.loading = true
		this.error = null
		this.notify()
		const shouldSkipDecryption = this._shouldSkipDecryption()
		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._fetchBatchedTree(reqGen, batchGen, disableCache, shouldSkipDecryption)
			return
		}

		const fetcher = async (): Promise<unknown> => {
			return await this.requestProvider.registerRequest<unknown>(this.apiUrl, {
				deduplicate: this.deduplicate,
				context: this.context ?? undefined,
				disableCache,
				skipDecryption: shouldSkipDecryption,
				_generation: reqGen,
				signal: this._abortController?.signal
			})
		}
		const key = `${this.contextKey}`

		if (!disableCache) {
			const { hydrated } = await this._tryHydrateTreeFromSsr(shouldSkipDecryption)
			if (hydrated) return
		}

		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) clearSSRData(key, this.context)
			try {
				const result = await fetchWithSSR<unknown>(key, fetcher, this.context)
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
		}

		try {
			await (this.SSR
				? fetcher()
				: this.requestProvider.registerRequest<unknown>(this.apiUrl, {
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache,
					skipDecryption: shouldSkipDecryption,
					_generation: reqGen,
					signal: this._abortController?.signal
				}))
			if (reqGen !== this._requestGeneration) return
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
			if (!this.SSR) this.error = null
		} catch (err) {
			if (reqGen === this._requestGeneration) this.error = err
		} finally {
			if (reqGen === this._requestGeneration) {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
		}
	}

	protected async _fetchBatchedTree(reqGen: number, batchGen: number, disableCache: boolean, shouldSkipDecryption: boolean): Promise<void> {
		const batchSize = this.batchSize as number
		const key = `${this.contextKey}`

		if (!disableCache) {
			const ssrRes = await this._tryHydrateTreeFromSsr(shouldSkipDecryption)
			if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			if (ssrRes.hydrated) {
				if (ssrRes.rowCountInBatch !== undefined && this.batchLoad !== 'onDemand' && this.allData.length < (this._expectedRowCount ?? this.rowCount) && ssrRes.rowCountInBatch >= batchSize) {
					this._streamRemainingTreeBatches(reqGen, batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
				}
				return
			}
		}

		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) clearSSRData(key, this.context)
			try {
				const result = await fetchWithSSR<unknown>(key, () => this.requestProvider.registerRequest<unknown>(this.apiUrl, {
					query: { pageNumber: 1, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache,
					skipDecryption: shouldSkipDecryption
				}), this.context)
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

		let batch1Result: unknown
		try {
			batch1Result = await this.requestProvider.registerRequest<unknown>(this.apiUrl, {
				query: { pageNumber: 1, pageSize: batchSize },
				deduplicate: this.deduplicate,
				context: this.context ?? undefined,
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

		this.initialLoad = false
		this.loading = false
		const norm1 = normalizeDataResult<TRow>(batch1Result)
		const batch1Rows = norm1 ? norm1.rows : (Array.isArray(batch1Result) ? (batch1Result as TRow[]) : [])
		if (this.batchLoad === 'onDemand' && this._lastBatch1CallbackGen !== batchGen) {
			if (norm1?.rowCount !== undefined) {
				this._expectedRowCount = norm1.rowCount
				if (!this.filter || this.filter.active === false) {
					this.rowCount = norm1.rowCount
				}
			}
			const processed1 = await this._processIncomingTreeRows(Array.isArray(batch1Rows) ? batch1Rows : [], () => reqGen !== this._requestGeneration || batchGen !== this._batchGeneration)
			if (!processed1 || reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
			if (this.loadedBatches.size > 0) this._mergeTreeRows(processed1)
			else this._applyTreeData(processed1)
			await this.loadPageData()
			if (reqGen !== this._requestGeneration || batchGen !== this._batchGeneration) return
		}
		this.loadedBatches.add(1)

		const totalExpected = this._expectedRowCount ?? this.rowCount
		emitBatchLoaded(this.onBatchLoaded, { pageNumber: 1, rows: batch1Rows, totalLoaded: this.allData.length, rowCount: totalExpected })
		if (this.allData.length >= totalExpected || batch1Rows.length < batchSize || this.batchLoad === 'onDemand') {
			this.isBatchLoading = false
			this.batchProgress = computeBatchProgress(this.allData.length, totalExpected)
			this.notify()
			return
		}
		await this._streamRemainingTreeBatches(reqGen, batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
	}

	protected async _streamRemainingTreeBatches(
		reqGen: number,
		batchGen: number,
		batchSize: number,
		disableCache: boolean,
		shouldSkipDecryption: boolean,
		startPage: number = 2
	): Promise<void> {
		const totalExpected = this._expectedRowCount ?? this.rowCount
		this.isBatchLoading = true
		this._isAccumulating = true
		this._isStreamingBatches = true
		this.batchProgress = computeBatchProgress(this.allData.length, totalExpected, true)
		this.notify()

		let currentPageNumber = startPage
		while (
			this._isAccumulating &&
			this._isStreamingBatches &&
			reqGen === this._requestGeneration &&
			batchGen === this._batchGeneration &&
			this.allData.length < totalExpected
		) {
			try {
				const batchRes = await this.requestProvider.registerRequest<unknown>(this.apiUrl, {
					query: { pageNumber: currentPageNumber, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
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
				const batchRows = normBatch ? normBatch.rows : (Array.isArray(batchRes) ? (batchRes as TRow[]) : [])
				this.loadedBatches.add(currentPageNumber)

				emitBatchLoaded(this.onBatchLoaded, { pageNumber: currentPageNumber, rows: batchRows, totalLoaded: this.allData.length, rowCount: totalExpected })
				this.batchProgress = computeBatchProgress(this.allData.length, totalExpected)
				this.notify()
				if (batchRows.length === 0 || batchRows.length < batchSize) break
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
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total: totalExpected, percent: 100 }
			this.notify()
		}
	}

	override async loadBatch(batchNumber: number, options?: { skipPageLoad?: boolean }): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0 || this.loadedBatches.has(batchNumber)) return
		if (this._inFlightBatches.has(batchNumber)) return this._inFlightBatches.get(batchNumber)

		const reqGen = this._requestGeneration
		const batchGen = this._batchGeneration
		const batchSize = this.batchSize
		const expectedUrl = this._activeUrl
		const isStale = () =>
			reqGen !== this._requestGeneration ||
			batchGen !== this._batchGeneration ||
			Boolean(expectedUrl && this._activeUrl && expectedUrl !== this._activeUrl)

		let resolveBatch!: () => void
		let rejectBatch!: (err: unknown) => void
		const loadPromise = new Promise<void>((res, rej) => { resolveBatch = res; rejectBatch = rej })
		this._inFlightBatches.set(batchNumber, loadPromise)

		;(async () => {
			this.isBatchLoading = true
			try {
				const batchRes = await this.requestProvider.registerRequest<unknown>(this.apiUrl, {
					query: { pageNumber: batchNumber, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache: false,
					skipDecryption: this._shouldSkipDecryption(),
					_generation: reqGen,
					signal: this._abortController?.signal,
					sideChannel: true
				})
				if (isStale()) return
				const normBatch = normalizeDataResult<TRow>(batchRes)
				if (normBatch?.rowCount !== undefined) {
					this._expectedRowCount = normBatch.rowCount
					if (!this.filter || this.filter.active === false) {
						this.rowCount = normBatch.rowCount
					}
				}
				const incomingRows = normBatch ? normBatch.rows : (Array.isArray(batchRes) ? (batchRes as TRow[]) : [])
				const rawRows = Array.isArray(incomingRows) ? incomingRows : []
				const processedRows = await this._processIncomingTreeRows(rawRows, isStale)
				if (!processedRows || isStale()) return

				this._mergeTreeRows(processedRows)
				this.loadedBatches.add(batchNumber)
				this._filterDirty = true
				this._sortDirty = true
				if (!options?.skipPageLoad) {
					await super.loadPageData()
					if (isStale()) return
				}

				const totalExpected = this._expectedRowCount ?? this.rowCount
				emitBatchLoaded(this.onBatchLoaded, { pageNumber: batchNumber, rows: rawRows, totalLoaded: this.allData.length, rowCount: totalExpected })
				this.batchProgress = computeBatchProgress(this.allData.length, totalExpected)
				this.error = null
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
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0 || this.batchLoad !== 'onDemand') return
		const missing = computeMissingBatchNumbers(startIndex, endIndex, this.batchSize, this._expectedRowCount ?? this.rowCount, this.loadedBatches)
		for (const b of missing) {
			await this.loadBatch(b)
		}
	}

	override loadRange(startIndex: number, endIndex: number): Promise<void> {
		return this.ensureRangeLoaded(startIndex, endIndex)
	}

	override async resolveRangeRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0 || options?.signal?.aborted) return []
		await this.ensureRangeLoaded(startIndex, endIndex)
		if (options?.signal?.aborted) return []
		return super.resolveRangeRows(startIndex, endIndex, options)
	}

	override async setCurrentPage(currentPage: number): Promise<void> {
		this._currentPage = currentPage
		this._pendingChangedKeys.add('currentPage')
		if (this.batchLoad === 'onDemand' && typeof this.batchSize === 'number' && this.batchSize > 0 && this.pageSize > 0) {
			const startIndex = (currentPage - 1) * this.pageSize
			await this.ensureRangeLoaded(startIndex, startIndex + this.pageSize)
		}
		await this.loadPageData()
		this.notify()
	}

	async ingestAllBatches(): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0) return
		const total = this._expectedRowCount ?? this.rowCount
		if (total <= 0) return
		const totalBatches = Math.ceil(total / this.batchSize)
		let loadedAny = false
		for (let b = 1; b <= totalBatches; b++) {
			if (!this.loadedBatches.has(b)) {
				await this.loadBatch(b, { skipPageLoad: true })
				loadedAny = true
			}
		}
		if (loadedAny && (this._filterDirty || this._sortDirty)) {
			await super.loadPageData()
		}
	}

	override async setFilter(filter: IDataFilter | null, immediate: boolean = false): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches() && filter && filter.active !== false) {
			await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Client-side filter', () => this.ingestAllBatches(), 'tree batches')
		}
		const res = super.setFilter(filter, immediate)
		if (res instanceof Promise) await res
		if (immediate) await this.loadPageData()
	}

	override async setSortList(sortList: IDataSort[], immediate: boolean = false): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches() && sortList && sortList.length > 0) {
			await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Client-side sort', () => this.ingestAllBatches(), 'tree batches')
		}
		const res = super.setSortList(sortList, immediate)
		if (res instanceof Promise) await res
		if (immediate) await this.loadPageData()
	}

	override async loadPageData(_options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches() && this._inFlightBatches.size === 0) {
			const hasActiveFilter = Boolean(this.filter && this.filter.active !== false)
			const hasActiveSort = Boolean(this.sortList && this.sortList.length > 0)
			if (hasActiveFilter || hasActiveSort) {
				await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Filter or sort', () => this.ingestAllBatches(), 'tree batches')
			}
		}
		return super.loadPageData()
	}

	async setAPIUrl(url: string) {
		const prevUrl = this.apiUrl
		const urlSwitched = Boolean(prevUrl) && url !== prevUrl
		this._bumpRequestGeneration(url)
		this._isAccumulating = false
		this._isStreamingBatches = false
		this.isBatchLoading = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.apiUrl = url
		if (!this.contextKey) this.setContextKey(url)
		if (urlSwitched) {
			this._collapsedNodes.clear()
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

		if (this.SSR && this.initialLoad) {
			const { hydrated } = await this._tryHydrateTreeFromSsr(this._shouldSkipDecryption())
			if (hydrated) return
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
		const result = await this.requestProvider.registerRequest(this.apiUrl, { method: 'POST', body: item, context: this.context ?? undefined })
		if (this.refreshOnMutation) {
			await this._clearMutationCaches()
			await this.refresh(true)
			return
		}
		let rawItem: TRow = item
		if (result && typeof result === 'object' && 'item' in result) rawItem = (result as { item: TRow }).item
		else if (result && typeof result === 'object' && ((result as Record<string, unknown>)[this.idKey] !== undefined || (result as Record<string, unknown>).id !== undefined)) rawItem = result as TRow

		const newItem = await prepareCreatedMutationRow<TRow>(this._getEncryptionHost(), rawItem, this._decryptedNodeMap)
		this.allData.push(newItem)
		if (this._expectedRowCount !== undefined) {
			this._expectedRowCount++
			this.rowCount = Math.max(this._expectedRowCount, this.allData.length)
		} else {
			this.rowCount = this.allData.length
		}
		this.invalidateStaticCache()
		await this.loadPageData()
		await this._clearMutationCaches()
	}

	async update(item: TRow): Promise<void> {
		if (!this.apiUrl) return
		const result = await this.requestProvider.registerRequest(this.apiUrl, { method: 'PUT', body: item, context: this.context ?? undefined })
		if (this.refreshOnMutation) {
			await this._clearMutationCaches()
			await this.refresh(true)
			return
		}
		const itemRec = item as Record<string, unknown>
		const rawTargetId = itemRec[this.idKey] ?? itemRec.id ?? itemRec._id
		const targetId = typeof rawTargetId === 'string' || typeof rawTargetId === 'number' ? rawTargetId : undefined
		const index = this.allData.findIndex(row => {
			const rowRec = row as Record<string, unknown> | null | undefined
			return (rowRec?.[this.idKey] ?? rowRec?.id ?? rowRec?._id) === targetId
		})
		if (index !== -1) {
			let updatedPlain: TRow = item
			if (result && typeof result === 'object' && 'item' in result) updatedPlain = (result as { item: TRow }).item
			else if (result && typeof result === 'object' && ((result as Record<string, unknown>)[this.idKey] !== undefined || (result as Record<string, unknown>).id !== undefined)) updatedPlain = result as TRow
			this.allData[index] = await prepareUpdatedMutationRow<TRow>(this._getEncryptionHost(), this.allData[index], targetId, updatedPlain, this._decryptedNodeMap)
			this.invalidateStaticCache()
			this._filterDirty = true
			this._sortDirty = true
			await this.loadPageData()
		} else if (targetId !== undefined) {
			this.invalidateDecryptedRow(targetId)
		}
		await this._clearMutationCaches()
	}

	async delete(items: TRow[]): Promise<void> {
		if (!this.apiUrl || !items || items.length === 0) return
		const ids = items
			.map(i => (i as Record<string, unknown>)[this.idKey] ?? (i as Record<string, unknown>).id ?? (i as Record<string, unknown>)._id)
			.filter((id): id is string | number => id !== undefined && id !== null)
		await this.requestProvider.registerRequest(this.apiUrl, { method: 'DELETE', body: { id: ids }, context: this.context ?? undefined })
		if (this.refreshOnMutation) {
			await this._clearMutationCaches()
			await this.refresh(true)
			return
		}
		const idsToDelete = new Set(ids)
		const remaining: TRow[] = []
		let deletedCount = 0
		for (const row of this.allData) {
			const rowRec = row as Record<string, unknown> | null | undefined
			const rowId = rowRec?.[this.idKey] ?? rowRec?.id ?? rowRec?._id
			if ((typeof rowId === 'string' || typeof rowId === 'number') && idsToDelete.has(rowId)) {
				this.invalidateDecryptedRow(row)
				deletedCount++
			} else {
				remaining.push(row)
			}
		}
		for (const id of idsToDelete) {
			this.invalidateDecryptedRow(id)
			this._collapsedNodes.delete(id)
		}
		this._assignAllData(remaining, true)
		const effectiveDeletedCount = this.batchLoad === 'onDemand' ? idsToDelete.size : deletedCount
		if (effectiveDeletedCount > 0 && this._expectedRowCount !== undefined) {
			this._expectedRowCount = Math.max(0, this._expectedRowCount - effectiveDeletedCount)
			this.rowCount = this._expectedRowCount
		}
		this.invalidateStaticCache()
		this._filterDirty = true
		this._sortDirty = true
		await this.loadPageData()
		await this._clearMutationCaches()
	}
}
