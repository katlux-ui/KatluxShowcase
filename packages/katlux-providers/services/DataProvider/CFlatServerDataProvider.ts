import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions, IProviderEncryptionOptions, IRowCountMeta } from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'
import { CLruMap } from './dataProviderHelpers/CLruMap'
import {
	computeCandidateRefillWaveSize,
	DEFAULT_CANDIDATE_REFILL_CONCURRENCY,
	DEFAULT_MAX_CANDIDATE_REFILL_PAGES,
	launchCandidateRefillWave,
	logCandidatePruningTelemetry,
	resolveCandidateRefillConcurrency,
	resolveMaxCandidateRefillPages,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from './candidateVerification'

export {
	DEFAULT_CANDIDATE_REFILL_CONCURRENCY,
	DEFAULT_MAX_CANDIDATE_REFILL_PAGES,
	MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP,
	MAX_CANDIDATE_REFILL_PAGES_HARD_CAP
} from './candidateVerification'

const DEFAULT_RANGE_CACHE_MAX_PAGES = 50

export class CFlatServerDataProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	pageDataHandler: TPageDataHandler<TRow> = (
		_currentPage: number,
		_pageSize: number,
		_filter: IDataFilter | null,
		_sortList: IDataSort[]
	): IDataResult<TRow> | Promise<IDataResult<TRow>> => {
		return {
			rows: [],
			rowCount: 0
		}
	}
	contextKey: string = ""
	encryption?: IProviderEncryptionOptions
	/**
	 * Bounded maximum number of server page fetches performed per page load or range fill
	 * during encrypted candidate verification (default: 3, hard cap: 20).
	 */
	maxCandidateRefillPages: number = DEFAULT_MAX_CANDIDATE_REFILL_PAGES
	/**
	 * Bounded maximum number of concurrent candidate-verification refill page requests issued per wave
	 * once `serverRowCount` is known (default: 2, hard cap: 10). Set to `1` for strictly sequential refills.
	 */
	candidateRefillConcurrency: number = DEFAULT_CANDIDATE_REFILL_CONCURRENCY
	protected _allData: TRow[] = []
	private _unpaginatedData: TRow[] | null = null
	private _unpaginatedDataSignature: string | null = null
	private _fetchAllRequestId = 0

	get unpaginatedData(): TRow[] | null {
		if (this._unpaginatedData !== null && this._unpaginatedDataSignature === this._querySignature()) {
			return this._unpaginatedData
		}
		return null
	}

	get allData(): TRow[] {
		if (this._unpaginatedData !== null && this._unpaginatedDataSignature === this._querySignature()) {
			return this._unpaginatedData
		}
		return this._allData
	}
	set allData(val: TRow[]) {
		this._fetchAllRequestId++
		this._unpaginatedData = null
		this._unpaginatedDataSignature = null
		this._allData = Array.isArray(val) ? val : []
	}

	protected _invalidateUnpaginatedData(): void {
		this._fetchAllRequestId++
		this._unpaginatedData = null
		this._unpaginatedDataSignature = null
	}

	protected override onFilterUpdated(): void {
		super.onFilterUpdated()
		this._invalidateUnpaginatedData()
	}

	protected override onSortUpdated(): void {
		super.onSortUpdated()
		this._invalidateUnpaginatedData()
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null
	private _rangeCache = new CLruMap<number, TRow[]>(DEFAULT_RANGE_CACHE_MAX_PAGES)
	private _rangeCacheSignature: string | null = null
	private _inFlightRangePages = new Map<number, Promise<TRow[]>>()
	private _verifiedStream: {
		signature: string
		rows: TRow[]
		nextServerPage: number
		serverRowCount: number | null
		fetchedServerRows: number
		discardedCount: number
		exhausted: boolean
		lastFillCapped: boolean
		lastFillPagesFetched: number
		prefetchedPages: Map<number, unknown>
		inFlight: Promise<void> | null
	} | null = null
	private _preserveVerifiedStreamOnNextLoad: boolean = false

	protected _invalidateRangeCache(): void {
		this._rangeCache.clear()
		this._inFlightRangePages.clear()
		this._rangeCacheSignature = null
	}

	protected _invalidateVerifiedStream(): void {
		this._verifiedStream = null
	}

	private _getVerifiedStreamRowCount(
		stream: NonNullable<CFlatServerDataProvider<TRow>['_verifiedStream']>
	): number {
		if (stream.exhausted) return stream.rows.length
		const serverTotal = stream.serverRowCount ?? 0
		return Math.max(stream.rows.length, serverTotal - stream.discardedCount)
	}

	private _getVerifiedStreamRowCountMeta(
		stream: NonNullable<CFlatServerDataProvider<TRow>['_verifiedStream']>
	): IRowCountMeta {
		const upperBound = this._getVerifiedStreamRowCount(stream)
		if (stream.exhausted) {
			return {
				accuracy: 'exact',
				verifiedCount: stream.rows.length,
				upperBound: stream.rows.length,
				hasMore: false,
				refillCapped: false,
				refillPagesFetched: stream.lastFillPagesFetched
			}
		}
		return {
			accuracy: 'approximate',
			verifiedCount: stream.rows.length,
			upperBound,
			hasMore: true,
			refillCapped: stream.lastFillCapped,
			refillPagesFetched: stream.lastFillPagesFetched
		}
	}

	private async _ensureVerifiedRowsCount(
		targetCount: number,
		signature: string,
		options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean; initialPagesFetched?: number }
	): Promise<NonNullable<CFlatServerDataProvider<TRow>['_verifiedStream']>> {
		if (!this._verifiedStream || this._verifiedStream.signature !== signature) {
			this._verifiedStream = {
				signature,
				rows: [],
				nextServerPage: 1,
				serverRowCount: null,
				fetchedServerRows: 0,
				discardedCount: 0,
				exhausted: false,
				lastFillCapped: false,
				lastFillPagesFetched: 0,
				prefetchedPages: new Map(),
				inFlight: null
			}
		}
		const stream = this._verifiedStream
		if (options?.disableCache) {
			stream.prefetchedPages.clear()
		}
		const maxPages = resolveMaxCandidateRefillPages(this.maxCandidateRefillPages)
		const concurrency = resolveCandidateRefillConcurrency(this.candidateRefillConcurrency)
		let pagesFetched = Math.max(0, options?.initialPagesFetched ?? 0)
		let stoppedEarly = false

		while (!stream.exhausted && stream.rows.length < targetCount && pagesFetched < maxPages) {
			if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
				stoppedEarly = true
				break
			}
			if (stream.inFlight) {
				await stream.inFlight
				continue
			}

			const startPage = stream.nextServerPage
			const fetchSize = this._pageSize
			const remainingBudget = maxPages - pagesFetched
			const useBuffered = !options?.disableCache && stream.prefetchedPages.has(startPage)
			const waveSize = useBuffered
				? 1
				: computeCandidateRefillWaveSize({
					concurrency,
					remainingBudget,
					serverRowCount: stream.serverRowCount,
					fetchedServerRows: stream.fetchedServerRows,
					fetchSize
				})

			const runWave = (async () => {
				const wave = useBuffered
					? (() => {
						const bufferedValue = stream.prefetchedPages.get(startPage) as IDataResult<TRow> | TRow[]
						const outcome: PromiseSettledResult<IDataResult<TRow> | TRow[]> = { status: 'fulfilled', value: bufferedValue }
						return {
							entries: [{
								serverPage: startPage,
								promise: Promise.resolve(outcome),
								getSettled: () => outcome
							}],
							abortRemaining: () => {},
							cleanup: () => {}
						}
					})()
					: launchCandidateRefillWave<IDataResult<TRow> | TRow[]>(
						startPage,
						waveSize,
						(serverPage, waveSignal) => this.pageDataHandler(
							serverPage,
							fetchSize,
							this.filter,
							this.sortList as IDataSort[],
							{
								disableCache: options?.disableCache,
								signal: waveSignal,
								sideChannel: serverPage > 1 || Boolean(options?.sideChannel)
							}
						),
						options?.signal
					)

				try {
					if (wave.entries.length === 0) {
						stoppedEarly = true
						return
					}

					const stagedRows: TRow[] = []
					const stagedTelemetry: Array<{ discardedCount: number; candidateCount: number }> = []
					let stagedServerRowCount = stream.serverRowCount
					let stagedFetchedServerRows = stream.fetchedServerRows
					let stagedDiscardedCount = stream.discardedCount
					let stagedNextServerPage = stream.nextServerPage
					let stagedExhausted = false
					let stagedPagesFetched = 0
					let targetReached = false
					let lastProcessedIndex = -1

					for (let i = 0; i < wave.entries.length; i++) {
						const entry = wave.entries[i]
						const outcome = await entry.promise
						if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
							wave.abortRemaining()
							stoppedEarly = true
							return
						}
						if (outcome.status === 'rejected') {
							wave.abortRemaining()
							throw outcome.reason
						}

						const returnedData = outcome.value
						stagedPagesFetched++
						lastProcessedIndex = i

						if (!returnedData) {
							stagedExhausted = true
							wave.abortRemaining()
							break
						}

						const normalized = normalizeDataResult<TRow>(returnedData)
						const legacyRecord = returnedData as IDataResult<TRow>
						let rows: TRow[] = normalized ? normalized.rows : (legacyRecord.rows || [])
						const reportedRowCount: number = normalized ? normalized.rowCount : (legacyRecord.rowCount ?? 0)
						const rawBatchCount = rows.length

						if (stagedServerRowCount === null || reportedRowCount > 0) {
							stagedServerRowCount = reportedRowCount
						}
						stagedFetchedServerRows += rawBatchCount
						stagedNextServerPage = entry.serverPage + 1

						if (this.encryption?.enabled && rawBatchCount > 0) {
							const { rows: decRows, decrypted } = await decryptPageRows(
								rows,
								this.encryption,
								(this as { apiUrl?: string }).apiUrl || this.contextKey,
								this.idKey
							)
							if (decrypted) rows = decRows
						}
						if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
							wave.abortRemaining()
							stoppedEarly = true
							return
						}

						const { verifiedRows, discardedCount } = verifyServerCandidateRows(
							rows,
							this.filter,
							this.encryption,
							{ contextLabel: this.constructor.name, logTelemetry: false }
						)
						stagedRows.push(...verifiedRows)
						stagedDiscardedCount += discardedCount
						if (discardedCount > 0) {
							stagedTelemetry.push({ discardedCount, candidateCount: rows.length })
						}

						if (
							fetchSize <= 0 ||
							rawBatchCount === 0 ||
							rawBatchCount < fetchSize ||
							(stagedServerRowCount !== null && stagedServerRowCount > 0 && stagedFetchedServerRows >= stagedServerRowCount) ||
							stagedServerRowCount === 0
						) {
							stagedExhausted = true
							wave.abortRemaining()
							break
						}

						if (stream.rows.length + stagedRows.length >= targetCount) {
							targetReached = true
							break
						}
					}

					if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
						wave.abortRemaining()
						stoppedEarly = true
						return
					}

					// Atomic commit: update verified stream state only after all required pages in the wave succeed.
					stream.rows.push(...stagedRows)
					stream.serverRowCount = stagedServerRowCount
					stream.fetchedServerRows = stagedFetchedServerRows
					stream.discardedCount = stagedDiscardedCount
					stream.nextServerPage = stagedNextServerPage
					stream.exhausted = stagedExhausted
					pagesFetched += stagedPagesFetched

					for (const entry of stagedTelemetry) {
						logCandidatePruningTelemetry(this.constructor.name, entry.discardedCount, entry.candidateCount)
					}

					if (useBuffered) {
						stream.prefetchedPages.delete(startPage)
					}
					if (stagedExhausted) {
						stream.prefetchedPages.clear()
					} else {
						for (const key of Array.from(stream.prefetchedPages.keys())) {
							if (key < stagedNextServerPage) {
								stream.prefetchedPages.delete(key)
							}
						}
						if (targetReached && !useBuffered && !options?.disableCache) {
							// Retain contiguous already-settled surplus pages so subsequent navigation reuses them without re-fetching.
							for (let j = lastProcessedIndex + 1; j < wave.entries.length; j++) {
								const extra = wave.entries[j].getSettled()
								if (extra?.status === 'fulfilled' && extra.value !== null && extra.value !== undefined) {
									stream.prefetchedPages.set(wave.entries[j].serverPage, extra.value)
								} else {
									break
								}
							}
						}
						wave.abortRemaining()
					}
				} finally {
					wave.cleanup()
				}
			})()

			stream.inFlight = runWave
			try {
				await runWave
			} finally {
				if (stream.inFlight === runWave) {
					stream.inFlight = null
				}
			}
		}

		if (!stoppedEarly && this._verifiedStream === stream) {
			stream.lastFillPagesFetched = pagesFetched
			stream.lastFillCapped = !stream.exhausted && stream.rows.length < targetCount && pagesFetched >= maxPages
		}

		return stream
	}

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
		}
		if (options?.maxCandidateRefillPages !== undefined) {
			this.maxCandidateRefillPages = resolveMaxCandidateRefillPages(options.maxCandidateRefillPages)
		}
		if (options?.candidateRefillConcurrency !== undefined) {
			this.candidateRefillConcurrency = resolveCandidateRefillConcurrency(options.candidateRefillConcurrency)
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = encryption
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	async setPageDataHandler(handler: TPageDataHandler<TRow>) {
		this.cancelPending()
		this.pageDataHandler = handler
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
		await this.loadPageData()
	}

	override setCurrentPage(currentPage: number): void | Promise<void> {
		this._preserveVerifiedStreamOnNextLoad = true
		try {
			return super.setCurrentPage(currentPage)
		} finally {
			this._preserveVerifiedStreamOnNextLoad = false
		}
	}

	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return
		await this._runLoadPageData(options)
	}

	private async _applySSRNormalizedResult(
		normalized: { rows: TRow[]; rowCount: number },
		requestId: number,
		targetPage: number,
		querySignature: string,
		needsPostVerification: boolean,
		fetchOptions: { disableCache?: boolean; signal?: AbortSignal }
	): Promise<void> {
		if (requestId !== this.latestRequestId) return
		let rows: TRow[] = normalized.rows
		const rawBatchCount = rows.length
		if (this.encryption?.enabled && rawBatchCount > 0) {
			const { rows: decRows, decrypted } = await decryptPageRows(
				rows,
				this.encryption,
				(this as { apiUrl?: string }).apiUrl || this.contextKey,
				this.idKey
			)
			if (decrypted) rows = decRows
		}
		if (requestId !== this.latestRequestId) return

		if (needsPostVerification) {
			const { verifiedRows, discardedCount } = verifyServerCandidateRows(
				rows,
				this.filter,
				this.encryption,
				{ contextLabel: this.constructor.name }
			)
			const exhausted =
				this._pageSize <= 0 ||
				rawBatchCount === 0 ||
				rawBatchCount < this._pageSize ||
				rawBatchCount >= normalized.rowCount ||
				normalized.rowCount === 0
			const targetStart = this._pageSize > 0 ? (targetPage - 1) * this._pageSize : 0
			const targetEnd = this._pageSize > 0 ? targetPage * this._pageSize : Number.POSITIVE_INFINITY
			const maxPages = resolveMaxCandidateRefillPages(this.maxCandidateRefillPages)
			this._verifiedStream = {
				signature: querySignature,
				rows: [...verifiedRows],
				nextServerPage: targetPage + 1,
				serverRowCount: normalized.rowCount,
				fetchedServerRows: rawBatchCount,
				discardedCount,
				exhausted,
				lastFillCapped: !exhausted && verifiedRows.length < targetEnd && maxPages <= 1,
				lastFillPagesFetched: 1,
				prefetchedPages: new Map(),
				inFlight: null
			}
			const stream = !exhausted && this._verifiedStream.rows.length < targetEnd && maxPages > 1
				? await this._ensureVerifiedRowsCount(targetEnd, querySignature, { ...fetchOptions, initialPagesFetched: 1 })
				: this._verifiedStream
			if (requestId !== this.latestRequestId || fetchOptions.signal?.aborted) return
			const pageRows = this._pageSize > 0 ? stream.rows.slice(targetStart, targetEnd) : stream.rows.slice()
			const verifiedRowCount = this._getVerifiedStreamRowCount(stream)
			const verifiedRowCountMeta = this._getVerifiedStreamRowCountMeta(stream)
			this.batchUpdates(() => {
				this._allData = pageRows
				this.pageData = pageRows
				this.rowCount = verifiedRowCount
				this.rowCountMeta = verifiedRowCountMeta
				this.initialLoad = false
			})
			return
		}

		this.batchUpdates(() => {
			this._allData = rows
			this.pageData = rows
			this.rowCount = normalized.rowCount
			this.rowCountMeta = null
			this.initialLoad = false
		})
	}

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number }): Promise<void> {
		if (!this.pageDataHandler) return

		const preserveStream = this._preserveVerifiedStreamOnNextLoad
		this._preserveVerifiedStreamOnNextLoad = false

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading = true
		this.error = null

		const querySignature = this._querySignature()
		this._invalidateRangeCache()
		if (!preserveStream || options?.disableCache === true || (this._verifiedStream && this._verifiedStream.signature !== querySignature)) {
			this._invalidateVerifiedStream()
		}
		const targetPage = options?.page ?? this.currentPage
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		const needsPostVerification = !isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)

		// Stable key generation for SSR hydration
		const stableStringify = (val: unknown) => JSON.stringify(val === undefined ? "" : val)
		const key = [
			this.contextKey,
			targetPage,
			this.pageSize,
			stableStringify(this.filter),
			stableStringify(this.sortList)
		].join('-')

		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler(
			targetPage,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			fetchOptions
		)

		try {
			// Check existing data from SSR payload first (if SSR enabled)
			if (!options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<unknown>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, targetPage, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			// SSR hydration fetch
			if (this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
				const result = await fetchWithSSR<unknown>(key, fetcher, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, targetPage, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			if (needsPostVerification) {
				const targetStart = this._pageSize > 0 ? (targetPage - 1) * this._pageSize : 0
				const targetEnd = this._pageSize > 0 ? targetPage * this._pageSize : Number.POSITIVE_INFINITY
				const stream = await this._ensureVerifiedRowsCount(targetEnd, querySignature, {
					disableCache: options?.disableCache,
					signal: fetchOptions.signal
				})
				if (requestId !== this.latestRequestId || fetchOptions.signal?.aborted) return

				const verifiedRowCount = this._getVerifiedStreamRowCount(stream)
				const verifiedRowCountMeta = this._getVerifiedStreamRowCountMeta(stream)
				const pageRows = this._pageSize > 0 ? stream.rows.slice(targetStart, targetEnd) : stream.rows.slice()
				this._allData = pageRows
				this.batchUpdates(() => {
					this.pageData = pageRows
					this.rowCount = verifiedRowCount
					this.rowCountMeta = verifiedRowCountMeta
					this.initialLoad = false
				})
				return
			}

			// Standard fetch execution
			const returnedData = await fetcher()

			// Discard stale out-of-order responses
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				const rowCount: number = normalized ? normalized.rowCount : (returnedData.rowCount ?? 0)

				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
					if (decrypted) rows = decRows
				}

				this._allData = rows
				this.batchUpdates(() => {
					this.pageData = rows
					this.rowCount = rowCount
					this.rowCountMeta = null
					this.initialLoad = false
				})
			} else {
				this.initialLoad = false
			}
		} catch (err: unknown) {
			const errorLike = err as { name?: string; cause?: { name?: string }; message?: string } | null | undefined
			const isAbort = errorLike?.name === 'AbortError' || errorLike?.cause?.name === 'AbortError' || errorLike?.message?.toLowerCase().includes('abort')
			if (isAbort) return
			if (requestId === this.latestRequestId) {
				this.error = err
				this.initialLoad = false
			}
		} finally {
			if (requestId === this.latestRequestId) {
				this.loading = false
				this.initialLoad = false
				this.notify()
			}
		}
	}

	/**
	 * Fetches the complete unpaginated dataset from the server (e.g. for charts or exports).
	 * Passes `pageSize: 0` and `sideChannel: true` to `pageDataHandler` without mutating
	 * `pageData`, `currentPage`, `pageSize`, `rowCount`, or `_allData`.
	 * Stores the result in `_unpaginatedData` (exposed via `unpaginatedData` and `allData`
	 * while the active query signature matches), calls `notify()`, and returns the rows.
	 */
	override async fetchAll(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<TRow[]> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return []
		const sig = this._querySignature()
		const activeFilter = this.filter
		const fetchAllId = ++this._fetchAllRequestId
		const result = await this.pageDataHandler(
			1,
			0,
			activeFilter,
			this._sortList,
			{ ...options, sideChannel: true }
		)
		if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || options?.signal?.aborted) {
			return []
		}
		if (result) {
			const normalized = normalizeDataResult<TRow>(result)
			let rows: TRow[] = normalized ? normalized.rows : ((result as IDataResult<TRow>).rows || [])
			if (this.encryption?.enabled && rows && rows.length > 0) {
				const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
				if (decrypted) rows = decRows
			}
			if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || options?.signal?.aborted) {
				return []
			}
			const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
			if (!isServerNoDecrypt && shouldPostVerifyServerFilter(activeFilter, this.encryption)) {
				const { verifiedRows } = verifyServerCandidateRows(
					rows,
					activeFilter,
					this.encryption,
					{ contextLabel: this.constructor.name }
				)
				rows = verifiedRows
			}
			this._unpaginatedData = rows
			this._unpaginatedDataSignature = sig
			this.notify()
			return rows
		}
		return []
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		this.cancelPending()
		this._currentPage = 1
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
		await this.loadPageData(hardRefresh ? { disableCache: true, page: 1 } : { page: 1 })
	}

	/**
	 * Side-channel random-access window slice resolution for server virtual scrolling.
	 * Fetches only the target server pages covering [startIndex, endIndex) without mutating
	 * `currentPage`, `pageData`, `loading`, or downloading preceding pages sequentially.
	 */
	override async resolveRangeRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0 || options?.signal?.aborted) return []
		if (this._rowCount > 0 && startIndex >= this._rowCount) return []
		if (this._pageSize <= 0 || !this.pageDataHandler) {
			return super.resolveRangeRows(startIndex, endIndex, options)
		}
		if (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server) return []

		const effectiveEnd = this._rowCount > 0 ? Math.min(endIndex, this._rowCount) : endIndex
		if (effectiveEnd <= startIndex) return []

		const sig = this._querySignature()
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (!isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const stream = await this._ensureVerifiedRowsCount(effectiveEnd, sig, { sideChannel: true, signal: options?.signal })
			if (options?.signal?.aborted || this._querySignature() !== sig || this._verifiedStream !== stream) {
				return []
			}
			const updatedRowCount = this._getVerifiedStreamRowCount(stream)
			const updatedMeta = this._getVerifiedStreamRowCountMeta(stream)
			this.batchUpdates(() => {
				if (updatedRowCount !== this._rowCount) {
					this.rowCount = updatedRowCount
				}
				this.rowCountMeta = updatedMeta
			})
			const clampedEnd = Math.min(effectiveEnd, stream.rows.length)
			if (clampedEnd <= startIndex) return []
			return stream.rows.slice(startIndex, clampedEnd)
		}

		if (this._rangeCacheSignature !== sig) {
			this._rangeCache.clear()
			this._inFlightRangePages.clear()
			this._rangeCacheSignature = sig
		}

		const ps = this._pageSize
		const startPage = Math.floor(startIndex / ps) + 1
		const endPage = Math.floor((effectiveEnd - 1) / ps) + 1

		const fetchPage = async (page: number): Promise<TRow[]> => {
			if (this._rangeCache.has(page)) {
				return this._rangeCache.get(page)!
			}
			const pStart = (page - 1) * ps
			const pEnd = this._rowCount > 0 ? Math.min(pStart + ps, this._rowCount) : pStart + ps
			if (
				!this.loading &&
				!this.hasPendingDebounce &&
				!this.error &&
				page === this._currentPage &&
				this._allData.length >= (pEnd - pStart)
			) {
				const existing = this._allData.slice(0, pEnd - pStart)
				if (existing.length > 0 && existing.every(r => r !== undefined)) {
					this._rangeCache.set(page, existing)
					return existing
				}
			}
			if (this._inFlightRangePages.has(page)) {
				return this._inFlightRangePages.get(page)!
			}
			const signal = options?.signal
			const promise = (async () => {
				const returnedData = await this.pageDataHandler(
					page,
					ps,
					this.filter,
					this.sortList as IDataSort[],
					signal ? { sideChannel: true, signal } : { sideChannel: true }
				)
				if (signal?.aborted || this._querySignature() !== sig || this._rangeCacheSignature !== sig) {
					return []
				}
				if (!returnedData) return []
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
					if (decrypted) rows = decRows
				}
				if (!signal?.aborted && this._querySignature() === sig && this._rangeCacheSignature === sig) {
					this._rangeCache.set(page, rows)
				}
				return rows
			})().finally(() => {
				if (this._inFlightRangePages.get(page) === promise) {
					this._inFlightRangePages.delete(page)
				}
			})
			if (!signal) {
				this._inFlightRangePages.set(page, promise)
			}
			return promise
		}

		const pageResults = await Promise.all(
			Array.from({ length: endPage - startPage + 1 }, (_, idx) => fetchPage(startPage + idx))
		)

		const collected: TRow[] = []
		for (let i = 0; i < pageResults.length; i++) {
			const page = startPage + i
			const pageRows = pageResults[i]
			const pageStartIdx = (page - 1) * ps
			for (let j = 0; j < pageRows.length; j++) {
				const absIdx = pageStartIdx + j
				if (absIdx >= startIndex && absIdx < effectiveEnd) {
					collected.push(pageRows[j])
				}
			}
		}
		return collected
	}

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}
}
