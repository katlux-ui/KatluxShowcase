import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions, IProviderEncryptionOptions } from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'
import { CLruMap } from './dataProviderHelpers/CLruMap'
import {
	MAX_CANDIDATE_REFILL_PAGES,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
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
	protected _allData: TRow[] = []
	private _unpaginatedData: TRow[] | null = null
	private _unpaginatedDataSignature: string | null = null
	private _fetchAllRequestId = 0
	protected _isAccumulating: boolean = false
	protected _inFlightLoadMore: boolean = false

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

	private async _ensureVerifiedRowsCount(
		targetCount: number,
		signature: string,
		options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean }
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
				inFlight: null
			}
		}
		const stream = this._verifiedStream
		let pagesFetched = 0

		while (!stream.exhausted && stream.rows.length < targetCount && pagesFetched < MAX_CANDIDATE_REFILL_PAGES) {
			if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
				break
			}
			if (stream.inFlight) {
				await stream.inFlight
				continue
			}

			pagesFetched++
			const serverPage = stream.nextServerPage
			const fetchSize = this._pageSize
			const useSideChannel = serverPage > 1 || Boolean(options?.sideChannel)
			const fetchOpts = {
				disableCache: options?.disableCache,
				signal: options?.signal,
				sideChannel: useSideChannel
			}

			const runFetch = (async () => {
				const returnedData = await this.pageDataHandler(
					serverPage,
					fetchSize,
					this.filter,
					this.sortList as IDataSort[],
					fetchOpts
				)
				if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedStream !== stream) {
					return
				}
				if (!returnedData) {
					stream.exhausted = true
					return
				}
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				const reportedRowCount: number = normalized ? normalized.rowCount : (returnedData.rowCount ?? 0)
				const rawBatchCount = rows.length

				if (stream.serverRowCount === null || reportedRowCount > 0) {
					stream.serverRowCount = reportedRowCount
				}
				stream.fetchedServerRows += rawBatchCount
				stream.nextServerPage = serverPage + 1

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
					return
				}

				const { verifiedRows, discardedCount } = verifyServerCandidateRows(
					rows,
					this.filter,
					this.encryption,
					{ contextLabel: this.constructor.name }
				)
				stream.rows.push(...verifiedRows)
				stream.discardedCount += discardedCount

				if (
					fetchSize <= 0 ||
					rawBatchCount === 0 ||
					rawBatchCount < fetchSize ||
					(stream.serverRowCount !== null && stream.serverRowCount > 0 && stream.fetchedServerRows >= stream.serverRowCount) ||
					stream.serverRowCount === 0
				) {
					stream.exhausted = true
				}
			})()

			stream.inFlight = runFetch
			try {
				await runFetch
			} finally {
				if (stream.inFlight === runFetch) {
					stream.inFlight = null
				}
			}
		}

		return stream
	}

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = encryption
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	async setPageDataHandler(handler: TPageDataHandler<TRow>) {
		this.cancelPending()
		this.pageDataHandler = handler
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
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

	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number; accumulate?: boolean }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return
		const promise = this._runLoadPageData(options)
		if (options?.accumulate !== true) {
			this._activePageLoad = promise
		}
		try {
			await promise
		} finally {
			if (this._activePageLoad === promise) {
				this._activePageLoad = null
			}
		}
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
			this._verifiedStream = {
				signature: querySignature,
				rows: [...verifiedRows],
				nextServerPage: targetPage + 1,
				serverRowCount: normalized.rowCount,
				fetchedServerRows: rawBatchCount,
				discardedCount,
				exhausted,
				inFlight: null
			}
			const targetStart = this._pageSize > 0 ? (targetPage - 1) * this._pageSize : 0
			const targetEnd = this._pageSize > 0 ? targetPage * this._pageSize : Number.POSITIVE_INFINITY
			const stream = !exhausted && this._verifiedStream.rows.length < targetEnd
				? await this._ensureVerifiedRowsCount(targetEnd, querySignature, fetchOptions)
				: this._verifiedStream
			if (requestId !== this.latestRequestId) return
			const pageRows = this._pageSize > 0 ? stream.rows.slice(targetStart, targetEnd) : stream.rows.slice()
			const verifiedRowCount = this._getVerifiedStreamRowCount(stream)
			this.batchUpdates(() => {
				this._allData = pageRows
				this.pageData = pageRows
				this.rowCount = verifiedRowCount
				this.initialLoad = false
			})
			return
		}

		this.batchUpdates(() => {
			this._allData = rows
			this.pageData = rows
			this.rowCount = normalized.rowCount
			this.initialLoad = false
		})
	}

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number; accumulate?: boolean }): Promise<void> {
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

		// Accumulation is an explicit per-request intent (set only by loadMore), never inferred from
		// instance state, so a regular reload racing a loadMore can never be appended.
		const accumulate = options?.accumulate === true
		const querySignature = this._querySignature()
		if (!accumulate) {
			this._invalidateRangeCache()
			if (!preserveStream || options?.disableCache === true || (this._verifiedStream && this._verifiedStream.signature !== querySignature)) {
				this._invalidateVerifiedStream()
			}
		}
		const targetPage = options?.page ?? (accumulate ? ((this._loadedThroughPage ?? this._currentPage) + 1) : this.currentPage)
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
			if (!accumulate && !options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<unknown>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, targetPage, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			// SSR hydration fetch
			if (!accumulate && this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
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
					signal: fetchOptions.signal,
					sideChannel: accumulate
				})
				if (requestId !== this.latestRequestId) return

				const verifiedRowCount = this._getVerifiedStreamRowCount(stream)
				if (accumulate) {
					if (querySignature !== this._querySignature()) return
					const nextChunk = this._pageSize > 0 ? stream.rows.slice(targetStart, targetEnd) : stream.rows
					const merged = this.mergeUniqueRows(this.pageData, nextChunk)
					this._allData = merged
					this.batchUpdates(() => {
						this.applyAccumulatedPageData(merged, targetPage)
						this.rowCount = verifiedRowCount
						this.initialLoad = false
					})
				} else {
					const pageRows = this._pageSize > 0 ? stream.rows.slice(targetStart, targetEnd) : stream.rows.slice()
					this._allData = pageRows
					this.batchUpdates(() => {
						this.pageData = pageRows
						this.rowCount = verifiedRowCount
						this.initialLoad = false
					})
				}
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

				if (accumulate) {
					// Discard the chunk if the query changed while it was in flight: its page offset
					// belongs to the previous filter/sort and must not be mixed into the new result set.
					if (querySignature !== this._querySignature()) return
					// Accumulate on top of the displayed rows (not _allData, which fetchAll() may have
					// replaced with the full unpaginated dataset).
					const merged = this.mergeUniqueRows(this.pageData, rows)
					this._allData = merged
					this.batchUpdates(() => {
						this.applyAccumulatedPageData(merged, targetPage)
						this.rowCount = rowCount
						this.initialLoad = false
					})
				} else {
					this._allData = rows
					this.batchUpdates(() => {
						this.pageData = rows
						this.rowCount = rowCount
						this.initialLoad = false
					})
				}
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
	 * Paginated mode: `currentPage * pageSize < rowCount`.
	 * Accumulating mode (after loadMore): `lastAppendedPage * pageSize < rowCount`.
	 * `_allData.length` is intentionally NOT used: in paginated mode it only holds the current
	 * page (always < rowCount), and after fetchAll() it holds the full dataset.
	 */
	override get hasMore(): boolean {
		if (this._rowCount <= 0 || this._pageSize <= 0) return false
		const effectivePage = this._loadedThroughPage ?? this._currentPage
		return (effectivePage * this._pageSize) < this._rowCount
	}

	/**
	 * Appends the next server page to the displayed rows without mutating `currentPage`.
	 */
	override async loadMore(): Promise<void> {
		if (this.loading && this._activePageLoad && !this._inFlightLoadMore) {
			try {
				await this._activePageLoad
			} catch {
				// Errors from the originating load are handled by the loader
			}
		}
		if (!this.hasMore || this.loading || this._inFlightLoadMore) return
		// A filter/sort change is pending (debounced): do not append a page of the new query
		// onto rows that belong to the previous one.
		if (this._loadedQuerySignature !== null && this._loadedQuerySignature !== this._querySignature()) return
		this._inFlightLoadMore = true
		this._isAccumulating = true
		try {
			const nextPage = (this._loadedThroughPage ?? this._currentPage) + 1
			await this.loadPageData({ page: nextPage, accumulate: true })
		} finally {
			this._isAccumulating = false
			this._inFlightLoadMore = false
		}
	}

	/**
	 * Fetches the complete unpaginated dataset from the server (e.g. for charts or exports).
	 * Passes pageSize: 0 to the page data handler without modifying this provider's active paginated `pageSize`.
	 * Stores the result in `_allData` and returns it.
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
	override async resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0) return []
		if (this._rowCount > 0 && startIndex >= this._rowCount) return []
		if (this._pageSize <= 0 || !this.pageDataHandler) {
			return super.resolveRangeRows(startIndex, endIndex)
		}
		if (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server) return []

		const effectiveEnd = this._rowCount > 0 ? Math.min(endIndex, this._rowCount) : endIndex
		if (effectiveEnd <= startIndex) return []

		const sig = this._querySignature()
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (!isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const stream = await this._ensureVerifiedRowsCount(effectiveEnd, sig, { sideChannel: true })
			if (this._querySignature() !== sig || this._verifiedStream !== stream) {
				return []
			}
			const updatedRowCount = this._getVerifiedStreamRowCount(stream)
			if (updatedRowCount !== this._rowCount) {
				this.rowCount = updatedRowCount
			}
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
			if (this._loadedQuerySignature === null || this._loadedQuerySignature === sig) {
				let existing: TRow[] | null = null
				if (
					this._loadedThroughPage !== null &&
					this._currentPage === 1 &&
					page <= this._loadedThroughPage &&
					this._allData.length >= pEnd
				) {
					existing = this._allData.slice(pStart, pEnd)
				} else if (
					this._loadedThroughPage === null &&
					page === this._currentPage &&
					this._allData.length >= (pEnd - pStart)
				) {
					existing = this._allData.slice(0, pEnd - pStart)
				}
				if (existing && existing.length > 0 && existing.every(r => r !== undefined)) {
					this._rangeCache.set(page, existing)
					return existing
				}
			}
			if (this._inFlightRangePages.has(page)) {
				return this._inFlightRangePages.get(page)!
			}
			const promise = (async () => {
				const returnedData = await this.pageDataHandler(
					page,
					ps,
					this.filter,
					this.sortList as IDataSort[],
					{ sideChannel: true }
				)
				if (this._querySignature() !== sig || this._rangeCacheSignature !== sig) {
					return []
				}
				if (!returnedData) return []
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
					if (decrypted) rows = decRows
				}
				if (this._querySignature() === sig && this._rangeCacheSignature === sig) {
					this._rangeCache.set(page, rows)
				}
				return rows
			})().finally(() => {
				if (this._inFlightRangePages.get(page) === promise) {
					this._inFlightRangePages.delete(page)
				}
			})
			this._inFlightRangePages.set(page, promise)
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
