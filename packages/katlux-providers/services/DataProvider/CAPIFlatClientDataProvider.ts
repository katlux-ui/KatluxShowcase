import type { IDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy, TDataRow, IDataFilter, IDataSort } from '../types'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'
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

export class CAPIFlatClientDataProvider<TRow = TDataRow> extends CFlatClientDataProvider<TRow> implements AAPIDataProvider<TRow> {

	apiUrl: string = ''
	contextKey: string = ''
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined
	protected _isAccumulating: boolean = false
	protected _isStreamingBatches: boolean = false
	protected _inFlightBatches: Map<number, Promise<void>> = new Map()
	protected _requestGeneration: number = 0
	protected _activeUrl: string = ''
	protected _abortController?: AbortController
	protected _knownIds: Set<string | number> = new Set()
	protected _loadedRowCount: number = 0
	protected _optimisticRowCountDelta: number = 0
	protected _optimisticallyCreatedIds: Set<string | number> = new Set()
	protected _optimisticallyDeletedIds: Set<string | number> = new Set()
	private _streamRefreshTimer?: ReturnType<typeof setTimeout>
	private _lastDataReceivedPromise: Promise<void> | null = null
	private _lastBatch1CallbackGen: number = -1
	private _suppressOnDemandWarn: boolean = false

	protected override _getApiUrl(): string | undefined {
		return this.apiUrl || undefined
	}

	override setData(data: TRow[]): Promise<void> | void {
		this._bumpRequestGeneration()
		this._isStreamingBatches = false
		this._optimisticRowCountDelta = 0
		this._optimisticallyCreatedIds.clear()
		this._optimisticallyDeletedIds.clear()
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

	protected _extractRowId(row: unknown): string | number | undefined {
		if (!row || typeof row !== 'object') return undefined
		const rec = row as Record<string, unknown>
		const id = rec[this.idKey] ?? rec.id ?? rec._id
		return typeof id === 'string' || typeof id === 'number' ? id : undefined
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
			if (id !== undefined) this._knownIds.add(id)
		}
	}

	protected override _countDefinedRows(): number {
		return this._loadedRowCount
	}

	protected override _evictOldestBatchesIfNeeded(activeBatch?: number): void {
		const beforeSize = this.loadedBatches.size
		super._evictOldestBatchesIfNeeded(activeBatch)
		if (this.loadedBatches.size < beforeSize) {
			this._resetIndexTrackers(this.allData)
		}
	}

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

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.apiUrl) this.apiUrl = options.apiUrl
		const optUrl = (options as (IDataProviderOptions & { url?: string }) | undefined)?.url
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
				this._optimisticRowCountDelta = 0
			}
			this._lastDataReceivedPromise = (async () => {
				const isReplacingDataset = !this._isAccumulating && !(this.batchLoad === 'onDemand' && this.loadedBatches.size > 0)
				if (isReplacingDataset) this.clearDecryptedCache()
				const processed = await this._processIncomingRows(safeRows, isStale)
				if (!processed || isStale()) return
				if (this._isAccumulating) {
					const appended: TRow[] = []
					for (const row of processed) {
						const id = this._extractRowId(row)
						if (id !== undefined && this._knownIds.has(id)) continue
						if (id !== undefined) this._knownIds.add(id)
						appended.push(row)
						this._loadedRowCount++
					}
					if (appended.length > 0) {
						// Replace array identity so shallowRef consumers (e.g. charts) react to streaming chunks
						super._assignAllData(this.allData.concat(appended), true)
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
		})
	}

	/** Encrypts or indexes incoming rows according to provider encryption settings. Returns null if request became stale. */
	protected async _processIncomingRows(incomingRows: TRow[], isStale: () => boolean): Promise<TRow[] | null> {
		const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), incomingRows, {
			populateCache: true,
			requireConfiguredFields: true,
			isStale
		})
		return res.stale ? null : res.rows
	}

	/** Places batch rows into `allData` at `targetIndex`, preserving sparse holes and updating row trackers. */
	protected _placeBatchRowsAt(processed: TRow[], targetIndex: number): void {
		if (processed.length === 0) return
		const nextAllData = this.allData.slice()
		if (targetIndex > nextAllData.length) this._isSparse = true
		if (nextAllData.length < targetIndex + processed.length) nextAllData.length = targetIndex + processed.length
		for (let i = 0; i < processed.length; i++) {
			const slot = targetIndex + i
			const prevRow = nextAllData[slot]
			const nextRow = processed[i]
			const nextId = nextRow !== undefined ? this._extractRowId(nextRow) : undefined
			if (nextId !== undefined && this._optimisticallyDeletedIds.has(nextId)) {
				continue
			}
			if (nextId !== undefined && this._optimisticallyCreatedIds.has(nextId)) {
				this._optimisticallyCreatedIds.delete(nextId)
			}
			if (prevRow !== undefined) {
				const prevId = this._extractRowId(prevRow)
				if (prevId !== undefined && this._optimisticallyCreatedIds.has(prevId) && prevId !== nextId) {
					// Preserve optimistically created item by moving it to the end instead of overwriting it
					nextAllData.push(prevRow)
				} else {
					if (prevRow !== nextRow) {
						this._decryptedRefCache.delete(prevRow as object)
						if (prevId !== undefined && prevId !== nextId) this.invalidateDecryptedRow(prevId)
					}
					if (prevId !== undefined) this._knownIds.delete(prevId)
					this._loadedRowCount = Math.max(0, this._loadedRowCount - 1)
				}
			}
			nextAllData[slot] = nextRow
			if (nextRow !== undefined) {
				this._loadedRowCount++
				if (nextId !== undefined) this._knownIds.add(nextId)
			}
		}
		super._assignAllData(nextAllData, true)
	}

	private get _effectiveLoadedCount(): number {
		return this._isSparse ? this._loadedRowCount : this.allData.length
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

	private async _tryHydrateFromSsr(
		reqGen: number,
		isStale: () => boolean,
		shouldSkipDecryption: boolean
	): Promise<{ hydrated: boolean; rowCountInBatch?: number }> {
		if (!this.contextKey || !this.initialLoad) return { hydrated: false }
		const raw = getSSRData<unknown>(`${this.contextKey}`, this.context)
		if (!raw) return { hydrated: false }

		const result = await decryptSsrPayloadIfNeeded(raw, this.encryption, this.apiUrl, this.idKey, shouldSkipDecryption)
		if (isStale()) return { hydrated: true }
		const normalized = normalizeDataResult<TRow>(result)
		if (!normalized) return { hydrated: false }

		const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), normalized.rows, {
			requireConfiguredFields: true,
			populateCache: true,
			isStale
		})
		if (res.stale) return { hydrated: true }

		this._assignAllData(res.rows, Boolean(this.isEncryptionEnabled && this.encryption?.decryptedCache))
		this.loadedBatches.add(1)
		this._filterDirty = true
		this._sortDirty = true
		if (normalized.rowCount !== undefined) {
			this._expectedRowCount = normalized.rowCount
			this.rowCount = normalized.rowCount
		}
		await this.loadPageData()
		if (isStale()) return { hydrated: true }
		this.initialLoad = false
		this.loading = false
		this.notify()
		return { hydrated: true, rowCountInBatch: normalized.rows.length }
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
		const shouldSkipDecryption = this._shouldSkipDecryption()
		if (typeof this.batchSize === 'number' && this.batchSize > 0) {
			await this._fetchBatched(reqGen, batchGen, disableCache, shouldSkipDecryption)
			return
		}

		const requestUrl = this.apiUrl
		const signal = this._abortController?.signal
		const fetcher = async (): Promise<unknown> => {
			const promise = this.requestProvider.registerRequest<unknown>(requestUrl, {
				deduplicate: this.deduplicate,
				context: this.context ?? undefined,
				disableCache,
				skipDecryption: shouldSkipDecryption,
				_generation: reqGen,
				signal
			})
			return await promise
		}
		const key = `${this.contextKey}`

		if (!disableCache && this.contextKey && this.initialLoad && getSSRData<unknown>(`${this.contextKey}`, this.context)) {
			const { hydrated } = await this._tryHydrateFromSsr(reqGen, () => reqGen !== this._requestGeneration, shouldSkipDecryption)
			if (hydrated) return
		}

		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) clearSSRData(key, this.context)
			try {
				const result = await fetchWithSSR<unknown>(key, fetcher, this.context)
				if (reqGen !== this._requestGeneration) return
				const encResult = result as { __encrypted?: unknown; ciphertext?: unknown } | null
				if (encResult && typeof encResult === 'object' && (encResult.__encrypted === true || encResult.ciphertext)) return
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

		try {
			await (this.SSR
				? fetcher()
				: this.requestProvider.registerRequest<unknown>(requestUrl, {
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache,
					skipDecryption: shouldSkipDecryption,
					_generation: reqGen,
					signal
				}))
			if (reqGen !== this._requestGeneration) return
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
			if (!this.SSR && reqGen === this._requestGeneration) this.error = null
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

	protected async _fetchBatched(reqGen: number, batchGen: number, disableCache: boolean, shouldSkipDecryption: boolean): Promise<void> {
		const batchSize = this.batchSize as number
		const key = `${this.contextKey}`
		const signal = this._abortController?.signal
		const requestUrl = this.apiUrl
		const isStale = () => reqGen !== this._requestGeneration || batchGen !== this._batchGeneration

		if (!disableCache && this.contextKey && this.initialLoad && getSSRData<unknown>(`${this.contextKey}`, this.context)) {
			const ssrRes = await this._tryHydrateFromSsr(reqGen, isStale, shouldSkipDecryption)
			if (ssrRes.hydrated) {
				if (!isStale() && ssrRes.rowCountInBatch !== undefined && this.batchLoad !== 'onDemand' && this._effectiveLoadedCount < (this._expectedRowCount ?? this.rowCount) && ssrRes.rowCountInBatch >= batchSize) {
					this._streamRemainingBatches(reqGen, batchGen, batchSize, disableCache, shouldSkipDecryption, 2)
				}
				return
			}
		}

		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) clearSSRData(key, this.context)
			try {
				const result = await fetchWithSSR<unknown>(key, () => this.requestProvider.registerRequest<unknown>(requestUrl, {
					query: { pageNumber: 1, pageSize: batchSize },
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache,
					skipDecryption: shouldSkipDecryption,
					_generation: reqGen,
					signal
				}), this.context)
				if (isStale()) return
				const encResult = result as { __encrypted?: unknown; ciphertext?: unknown } | null
				if (encResult && typeof encResult === 'object' && (encResult.__encrypted === true || encResult.ciphertext)) return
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
				if (!isStale()) {
					this.initialLoad = false
					this.loading = false
					this.notify()
				}
			}
			return
		}

		let batch1Result: unknown
		try {
			batch1Result = await this.requestProvider.registerRequest<unknown>(requestUrl, {
				query: { pageNumber: 1, pageSize: batchSize },
				deduplicate: this.deduplicate,
				context: this.context ?? undefined,
				disableCache,
				skipDecryption: shouldSkipDecryption,
				_generation: reqGen,
				signal
			})
			if (isStale()) return
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
			if (isStale()) return
			this.error = null
		} catch (err) {
			if (!isStale()) {
				this.error = err
				this.initialLoad = false
				this.loading = false
				this.isBatchLoading = false
				this.notify()
			}
			return
		}

		this.initialLoad = false
		this.loading = false
		const norm1 = normalizeDataResult<TRow>(batch1Result)
		const batch1Rows = norm1 ? norm1.rows : (Array.isArray(batch1Result) ? (batch1Result as TRow[]) : [])
		if (this.batchLoad === 'onDemand' && this._lastBatch1CallbackGen !== batchGen) {
			if (norm1?.rowCount !== undefined) {
				const adjustedTotal = Math.max(0, norm1.rowCount + this._optimisticRowCountDelta)
				this._expectedRowCount = adjustedTotal
				if (!this.filter || this.filter.active === false) {
					this.rowCount = adjustedTotal
				}
			}
			const processed1 = await this._processIncomingRows(Array.isArray(batch1Rows) ? batch1Rows : [], isStale)
			if (!processed1 || isStale()) return
			if (this.loadedBatches.size > 0) this._placeBatchRowsAt(processed1, 0)
			else this._assignAllData([...processed1], true)
			this._filterDirty = true
			this._sortDirty = true
			await this.loadPageData()
			if (isStale()) return
		}
		this.loadedBatches.add(1)

		emitBatchLoaded(this.onBatchLoaded, {
			pageNumber: 1,
			rows: batch1Rows,
			totalLoaded: this._loadedRowCount,
			rowCount: this._expectedRowCount ?? this.rowCount
		})

		const expectedTotal = this._expectedRowCount ?? this.rowCount
		if (this._effectiveLoadedCount >= expectedTotal || batch1Rows.length < batchSize || this.batchLoad === 'onDemand') {
			this.isBatchLoading = false
			this.batchProgress = computeBatchProgress(this._loadedRowCount, expectedTotal)
			this.notify()
			return
		}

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
		let cumulativeFetchedCount = this._effectiveLoadedCount
		this.batchProgress = computeBatchProgress(cumulativeFetchedCount, expectedTotal, true)
		this.notify()

		let currentPageNumber = startPage
		while (
			this._isAccumulating &&
			this._isStreamingBatches &&
			reqGen === this._requestGeneration &&
			batchGen === this._batchGeneration &&
			cumulativeFetchedCount < (this._expectedRowCount ?? this.rowCount)
		) {
			try {
				const prevLoadedRowCount = this._loadedRowCount
				const batchRes = await this.requestProvider.registerRequest<unknown>(requestUrl, {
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
				const newlyAppendedCount = Math.max(0, this._loadedRowCount - prevLoadedRowCount)
				cumulativeFetchedCount += newlyAppendedCount > 0 ? newlyAppendedCount : batchRows.length
				if (batchRows.length > 0) {
					this.loadedBatches.add(currentPageNumber)
					this._evictOldestBatchesIfNeeded(currentPageNumber)
				}

				const currentExpected = this._expectedRowCount ?? this.rowCount
				emitBatchLoaded(this.onBatchLoaded, {
					pageNumber: currentPageNumber,
					rows: batchRows,
					totalLoaded: this._loadedRowCount,
					rowCount: currentExpected
				})
				this.batchProgress = computeBatchProgress(cumulativeFetchedCount, currentExpected)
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
			const finalExpected = this._expectedRowCount ?? this.rowCount
			this.isBatchLoading = false
			this.batchProgress = { loaded: cumulativeFetchedCount, total: finalExpected, percent: 100 }
			this.notify()
		}
	}

	override async loadBatch(batchNumber: number, options?: { skipPageLoad?: boolean }): Promise<void> {
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0 || this.loadedBatches.has(batchNumber)) return
		if (this._inFlightBatches.has(batchNumber)) return this._inFlightBatches.get(batchNumber)

		const reqGen = this._requestGeneration
		const batchGen = this._batchGeneration
		const batchSize = this.batchSize
		const isStale = () => reqGen !== this._requestGeneration || batchGen !== this._batchGeneration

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
					sideChannel: true,
					signal: this._abortController?.signal
				})
				if (isStale()) return

				const normBatch = normalizeDataResult<TRow>(batchRes)
				if (normBatch?.rowCount !== undefined) {
					const effectiveTotal = Math.max(normBatch.rowCount, this.allData.length)
					this._expectedRowCount = effectiveTotal
					this.rowCount = effectiveTotal
					this._optimisticRowCountDelta = 0
				}
				const incomingRows = normBatch ? normBatch.rows : (Array.isArray(batchRes) ? (batchRes as TRow[]) : [])
				const rawRows = Array.isArray(incomingRows) ? incomingRows : []

				const processedRows = await this._processIncomingRows(rawRows, isStale)
				if (!processedRows || isStale()) return

				this._placeBatchRowsAt(processedRows, (batchNumber - 1) * batchSize)
				this.loadedBatches.add(batchNumber)
				this._evictOldestBatchesIfNeeded(batchNumber)
				this._filterDirty = true
				this._sortDirty = true
				if (!options?.skipPageLoad) {
					await this.loadPageData()
					if (isStale()) return
				}

				const loadedCount = this._loadedRowCount
				emitBatchLoaded(this.onBatchLoaded, { pageNumber: batchNumber, rows: rawRows, totalLoaded: loadedCount, rowCount: this._expectedRowCount ?? this.rowCount })
				this.batchProgress = computeBatchProgress(loadedCount, this._expectedRowCount ?? this.rowCount)
				this.error = null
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
		if (typeof this.batchSize !== 'number' || this.batchSize <= 0 || this.batchLoad !== 'onDemand') return
		const missing = computeMissingBatchNumbers(startIndex, endIndex, this.batchSize, this._expectedRowCount ?? this.rowCount, this.loadedBatches)
		for (const b of missing) {
			await this.loadBatch(b)
		}
	}

	override loadRange(startIndex: number, endIndex: number): Promise<void> {
		return this.ensureRangeLoaded(startIndex, endIndex)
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
		if (immediate && this.batchLoad === 'onDemand' && this.hasMissingBatches() && filter && filter.active !== false) {
			await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Client-side filter', () => this.ingestAllBatches({ skipPageLoad: true }))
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
		if (immediate && this.batchLoad === 'onDemand' && this.hasMissingBatches() && sortList && sortList.length > 0) {
			await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Client-side sort', () => this.ingestAllBatches({ skipPageLoad: true }))
		}
		this._suppressOnDemandWarn = immediate
		try {
			const res = super.setSortList(sortList, immediate)
			if (res instanceof Promise) await res
		} finally {
			this._suppressOnDemandWarn = false
		}
	}

	override async loadPageData(_options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this._suppressOnDemandWarn && this.batchLoad === 'onDemand' && this.hasMissingBatches() && this._inFlightBatches.size === 0) {
			const hasActiveFilter = Boolean(this.filter && this.filter.active !== false)
			const hasActiveSort = Boolean(this.sortList && this.sortList.length > 0)
			if (hasActiveFilter || hasActiveSort) {
				await applyOnDemandPolicy(this.onDemandFilterPolicy, 'Filter or sort', () => this.ingestAllBatches({ skipPageLoad: true }))
			}
		}
		return super.loadPageData()
	}

	async setAPIUrl(url: string) {
		const prevUrl = this.apiUrl
		const urlSwitched = Boolean(prevUrl) && url !== prevUrl
		const reqGen = this._bumpRequestGeneration(url)
		this._isAccumulating = false
		this._isStreamingBatches = false
		this.isBatchLoading = false
		this._inFlightBatches.clear()
		this.loadedBatches.clear()
		this.apiUrl = url
		if (!this.contextKey) this.setContextKey(url)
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

		if (this.SSR && this.initialLoad && this.contextKey && getSSRData<unknown>(`${this.contextKey}`, this.context)) {
			const { hydrated } = await this._tryHydrateFromSsr(reqGen, () => reqGen !== this._requestGeneration, this._shouldSkipDecryption())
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
			await this.refresh(true)
			return
		}
		let rawItem: TRow = item
		if (result && typeof result === 'object' && 'item' in result) {
			rawItem = (result as { item: TRow }).item
		} else if (result && typeof result === 'object' && this._extractRowId(result) !== undefined) {
			rawItem = result as TRow
		}
		const newItem = await prepareCreatedMutationRow(this._getEncryptionHost(), rawItem)
		const newId = this._extractRowId(newItem)
		if (newId !== undefined) this._knownIds.add(newId)

		this._optimisticRowCountDelta += 1
		if (this.batchLoad === 'onDemand' && (this._isSparse || (this._expectedRowCount !== undefined && this._expectedRowCount > this.allData.length))) {
			const prevExpected = this._expectedRowCount ?? this.allData.length
			const appendIndex = Math.max(prevExpected, this.allData.length)
			if (appendIndex > this.allData.length) this._isSparse = true
			if (newId !== undefined) this._optimisticallyCreatedIds.add(newId)
			const nextAllData = this.allData.slice()
			nextAllData[appendIndex] = newItem
			super._assignAllData(nextAllData, true)
			this._loadedRowCount++
			this._expectedRowCount = prevExpected + 1
			this.rowCount = this._expectedRowCount
		} else {
			super._assignAllData([...this.allData, newItem], true)
			this._loadedRowCount++
			if (this._expectedRowCount !== undefined) {
				this._expectedRowCount++
				this.rowCount = Math.max(this._expectedRowCount, this._loadedRowCount)
			} else {
				this.rowCount = this._loadedRowCount
			}
		}

		await this.loadPageData()
		await this._clearMutationCaches()
	}

	async update(item: TRow): Promise<void> {
		if (!this.apiUrl) return
		const result = await this.requestProvider.registerRequest(this.apiUrl, { method: 'PUT', body: item, context: this.context ?? undefined })
		if (this.refreshOnMutation) {
			await this.refresh(true)
			return
		}
		const targetId = this._extractRowId(item)
		const index = this.allData.findIndex(row => row !== undefined && row !== null && this._extractRowId(row) === targetId)
		if (index !== -1) {
			const updatedPlain = (result && typeof result === 'object' && 'item' in result)
				? (result as { item: TRow }).item
				: (result && typeof result === 'object' && this._extractRowId(result) !== undefined ? (result as TRow) : item)
			const nextAllData = this.allData.slice()
			nextAllData[index] = await prepareUpdatedMutationRow(this._getEncryptionHost(), nextAllData[index], targetId, updatedPlain)
			super._assignAllData(nextAllData, true)
			await this.loadPageData()
		} else if (targetId !== undefined) {
			this.invalidateDecryptedRow(targetId)
		}
		await this._clearMutationCaches()
	}

	async delete(items: TRow[]): Promise<void> {
		if (!this.apiUrl || !items || items.length === 0) return
		const ids = items.map(i => this._extractRowId(i)).filter((id): id is string | number => id !== undefined)
		await this.requestProvider.registerRequest(this.apiUrl, { method: 'DELETE', body: { id: ids }, context: this.context ?? undefined })
		if (this.refreshOnMutation) {
			await this.refresh(true)
			return
		}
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
					this.allData[i] = undefined as unknown as TRow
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
		for (const id of idsToDelete) this.invalidateDecryptedRow(id)
		if (this.batchLoad === 'onDemand') {
			for (const id of idsToDelete) {
				if (!this._knownIds.has(id)) this._optimisticallyDeletedIds.add(id)
			}
		}
		const effectiveDeletedCount = this.batchLoad === 'onDemand' ? idsToDelete.size : deletedCount
		if (effectiveDeletedCount > 0) {
			this._optimisticRowCountDelta -= effectiveDeletedCount
			if (this._expectedRowCount !== undefined) {
				this._expectedRowCount = Math.max(0, this._expectedRowCount - effectiveDeletedCount)
				this.rowCount = this._expectedRowCount
			} else {
				this.rowCount = Math.max(0, this.rowCount - effectiveDeletedCount)
			}
		}
		this._filterDirty = true
		this._sortDirty = true
		await this.loadPageData()
		await this._clearMutationCaches()
	}
}
