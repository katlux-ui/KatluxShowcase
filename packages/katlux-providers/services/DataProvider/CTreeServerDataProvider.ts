import { ADataProvider } from './ADataProvider'
import type {
	IDataSort,
	ITreeDataProviderOptions,
	TreePaginationMode,
	TTreePageDataHandler,
	TDataRow,
	ITreeDataProvider,
	IProviderEncryptionOptions
} from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'
import {
	getTreeRootsAndSlice,
	logCandidatePruningTelemetry,
	MAX_CANDIDATE_REFILL_PAGES,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from './candidateVerification'

/**
 * Server-side Tree Data Provider
 * 
 * Key difference from CTreeClientDataProvider:
 * - Tree structure, visibility, and pagination are handled SERVER-SIDE
 * - Client only sends expanded state to server
 * - Server returns already-paginated visible rows with __treeNode metadata
 * - No allData - server handles everything
 */
export class CTreeServerDataProvider<TRow = TDataRow> extends ADataProvider<TRow> implements ITreeDataProvider<TRow> {
	// Tree configuration (sent to server)
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state - toggled nodes (sent to server for visibility calculation)
	expandedNodes: Set<string | number> = new Set()

	// Server-side data handler
	pageDataHandler: TTreePageDataHandler<TRow> | null = null
	protected _isAccumulating: boolean = false
	contextKey: string = ""
	encryption?: IProviderEncryptionOptions

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		this.expandedNodes = new Set()
		this.pageDataHandler = null
		this.contextKey = ""

		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault !== undefined) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy
		if (options?.encryption) this.encryption = options.encryption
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

	async setPageDataHandler(handler: TTreePageDataHandler<TRow>) {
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

	private latestRequestId = 0
	private abortController: AbortController | null = null
	private _rangeCache = new Map<number, TRow[]>()
	private _rangeCacheSignature: string | null = null
	private _inFlightRangePages = new Map<number, Promise<TRow[]>>()
	private _verifiedTreeStream: {
		signature: string
		rawDecryptedNodes: TRow[]
		seenNodeIds: Set<unknown>
		visibleNodes: TRow[]
		nextServerPage: number
		serverRowCount: number | null
		fetchedServerRows: number
		discardedCount: number
		loggedDiscardedCount: number
		exhausted: boolean
		inFlight: Promise<void> | null
	} | null = null
	private _preserveVerifiedStreamOnNextLoad: boolean = false
	private _fetchAllRequestId = 0
	private _unpaginatedData: TRow[] | null = null

	get unpaginatedData(): TRow[] | null {
		if (this._unpaginatedCache && this._unpaginatedCache.sig === this._querySignature()) {
			return this._unpaginatedCache.rows
		}
		return null
	}

	get allData(): TRow[] {
		if (this._unpaginatedCache && this._unpaginatedCache.sig === this._querySignature()) {
			return this._unpaginatedCache.rows
		}
		return []
	}

	protected _invalidateUnpaginatedData(): void {
		this._fetchAllRequestId++
		this._unpaginatedData = null
		this._unpaginatedCache = null
	}

	protected override onFilterUpdated(): void {
		super.onFilterUpdated()
		this._invalidateUnpaginatedData()
	}

	protected override onSortUpdated(): void {
		super.onSortUpdated()
		this._invalidateUnpaginatedData()
	}

	protected _invalidateRangeCache(): void {
		this._rangeCache.clear()
		this._inFlightRangePages.clear()
		this._rangeCacheSignature = null
		this._invalidateUnpaginatedData()
	}

	protected _invalidateVerifiedStream(): void {
		this._verifiedTreeStream = null
	}

	private _createTreeParams() {
		return {
			expandedNodes: this.expandedNodes,
			parentKey: this.parentKey,
			idKey: this.idKey,
			paginateBy: this.paginateBy,
			expandedByDefault: this.expandedByDefault
		}
	}

	private _getTreeFilledItemCount(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>
	): number {
		if (this.paginateBy === 'root') {
			return getTreeRootsAndSlice(
				stream.visibleNodes,
				this.idKey,
				this.parentKey,
				0,
				stream.visibleNodes.length
			).rootCount
		}
		return stream.visibleNodes.length
	}

	private _getTreeVerifiedRowCount(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>
	): number {
		if (this.paginateBy === 'root') {
			const verifiedRoots = getTreeRootsAndSlice(
				stream.visibleNodes,
				this.idKey,
				this.parentKey,
				0,
				stream.visibleNodes.length
			).rootCount
			if (stream.exhausted) return verifiedRoots
			const rawRoots = getTreeRootsAndSlice(
				stream.rawDecryptedNodes,
				this.idKey,
				this.parentKey,
				0,
				stream.rawDecryptedNodes.length
			).rootCount
			const discardedRoots = Math.max(0, rawRoots - verifiedRoots)
			return Math.max(verifiedRoots, (stream.serverRowCount ?? 0) - discardedRoots)
		}
		if (stream.exhausted) return stream.visibleNodes.length
		return Math.max(stream.visibleNodes.length, (stream.serverRowCount ?? 0) - stream.discardedCount)
	}

	private _getTreePageRows(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>,
		page: number
	): TRow[] {
		if (this.pageSize <= 0) {
			return stream.visibleNodes.slice()
		}
		const startIdx = (page - 1) * this.pageSize
		const endIdx = page * this.pageSize
		if (this.paginateBy === 'root') {
			return getTreeRootsAndSlice(stream.visibleNodes, this.idKey, this.parentKey, startIdx, endIdx).rows
		}
		return stream.visibleNodes.slice(startIdx, endIdx)
	}

	private _appendAndVerifyTreeBatch(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>,
		rows: TRow[]
	): void {
		for (const row of rows) {
			if (row && typeof row === 'object') {
				const rowRec = row as Record<string, unknown>
				const nodeId = rowRec[this.idKey] ?? rowRec.id
				if (typeof nodeId === 'string' || typeof nodeId === 'number') {
					if (stream.seenNodeIds.has(nodeId)) continue
					stream.seenNodeIds.add(nodeId)
				}
			}
			stream.rawDecryptedNodes.push(row)
		}
		const { verifiedRows } = verifyServerCandidateRows(
			stream.rawDecryptedNodes,
			this.filter,
			this.encryption,
			{
				treeOptions: { idKey: this.idKey, parentKey: this.parentKey },
				contextLabel: this.constructor.name,
				logTelemetry: false
			}
		)
		stream.visibleNodes = verifiedRows
		stream.discardedCount = Math.max(0, stream.rawDecryptedNodes.length - verifiedRows.length)
	}

	private _flushTreeTelemetry(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>
	): void {
		if (stream.discardedCount > stream.loggedDiscardedCount) {
			logCandidatePruningTelemetry(
				this.constructor.name,
				stream.discardedCount - stream.loggedDiscardedCount,
				stream.rawDecryptedNodes.length
			)
			stream.loggedDiscardedCount = stream.discardedCount
		}
	}

	private async _ensureVerifiedTreeCount(
		targetCount: number,
		signature: string,
		options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean }
	): Promise<NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>> {
		if (!this._verifiedTreeStream || this._verifiedTreeStream.signature !== signature) {
			this._verifiedTreeStream = {
				signature,
				rawDecryptedNodes: [],
				seenNodeIds: new Set(),
				visibleNodes: [],
				nextServerPage: 1,
				serverRowCount: null,
				fetchedServerRows: 0,
				discardedCount: 0,
				loggedDiscardedCount: 0,
				exhausted: false,
				inFlight: null
			}
		}
		const stream = this._verifiedTreeStream
		let pagesFetched = 0

		while (
			!stream.exhausted &&
			this._getTreeFilledItemCount(stream) < targetCount &&
			pagesFetched < MAX_CANDIDATE_REFILL_PAGES
		) {
			if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
				break
			}
			if (stream.inFlight) {
				await stream.inFlight
				continue
			}

			pagesFetched++
			const serverPage = stream.nextServerPage
			const fetchSize = this.pageSize
			const useSideChannel = serverPage > 1 || Boolean(options?.sideChannel)
			const fetchOpts = {
				disableCache: options?.disableCache,
				signal: options?.signal,
				sideChannel: useSideChannel
			}

			const runFetch = (async () => {
				const returnedData = await this.pageDataHandler!(
					serverPage,
					fetchSize,
					this.filter,
					this.sortList as IDataSort[],
					this._createTreeParams(),
					fetchOpts
				)
				if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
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
				const batchProgressCount = this.paginateBy === 'root'
					? getTreeRootsAndSlice(rows, this.idKey, this.parentKey, 0, rows.length).rootCount
					: rawBatchCount
				stream.fetchedServerRows += batchProgressCount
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
				if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
					return
				}

				this._appendAndVerifyTreeBatch(stream, rows)

				if (
					fetchSize <= 0 ||
					rawBatchCount === 0 ||
					(this.paginateBy !== 'root' && rawBatchCount < fetchSize) ||
					(this.paginateBy === 'root' && batchProgressCount < fetchSize) ||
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

		this._flushTreeTelemetry(stream)
		return stream
	}

	protected override _querySignature(): string {
		const expandedArray = Array.from(this.expandedNodes).sort()
		return `${super._querySignature()}|${JSON.stringify(expandedArray)}|${this.paginateBy}`
	}

	/**
	 * Load page data from server
	 * Server handles tree building, visibility, and pagination
	 */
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
		querySignature: string,
		needsPostVerification: boolean,
		fetchOptions: { disableCache?: boolean; signal?: AbortSignal }
	): Promise<void> {
		if (requestId !== this.latestRequestId) return
		let rows = normalized.rows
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
			const batchProgressCount = this.paginateBy === 'root'
				? getTreeRootsAndSlice(rows, this.idKey, this.parentKey, 0, rows.length).rootCount
				: rawBatchCount
			const exhausted =
				this.pageSize <= 0 ||
				rawBatchCount === 0 ||
				(this.paginateBy !== 'root' && rawBatchCount < this.pageSize) ||
				(this.paginateBy === 'root' && batchProgressCount < this.pageSize) ||
				batchProgressCount >= normalized.rowCount ||
				normalized.rowCount === 0
			const stream = {
				signature: querySignature,
				rawDecryptedNodes: [] as TRow[],
				seenNodeIds: new Set<unknown>(),
				visibleNodes: [] as TRow[],
				nextServerPage: this.currentPage + 1,
				serverRowCount: normalized.rowCount,
				fetchedServerRows: batchProgressCount,
				discardedCount: 0,
				loggedDiscardedCount: 0,
				exhausted,
				inFlight: null as Promise<void> | null
			}
			this._appendAndVerifyTreeBatch(stream, rows)
			this._flushTreeTelemetry(stream)
			this._verifiedTreeStream = stream

			const targetEnd = this.pageSize > 0 ? this.currentPage * this.pageSize : Number.POSITIVE_INFINITY
			const activeStream = !exhausted && this._getTreeFilledItemCount(stream) < targetEnd
				? await this._ensureVerifiedTreeCount(targetEnd, querySignature, fetchOptions)
				: stream
			if (requestId !== this.latestRequestId) return
			const pageRows = this._getTreePageRows(activeStream, this.currentPage)
			const verifiedRowCount = this._getTreeVerifiedRowCount(activeStream)
			this.batchUpdates(() => {
				this.pageData = pageRows
				this.rowCount = verifiedRowCount
				this.initialLoad = false
			})
			return
		}

		this.batchUpdates(() => {
			this.pageData = rows
			this.rowCount = normalized.rowCount
			this.initialLoad = false
		})
	}

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number; accumulate?: boolean }): Promise<void> {
		if (!this.pageDataHandler) return
		const accumulate = options?.accumulate === true
		const targetPage = options?.page ?? (accumulate ? ((this._loadedThroughPage ?? this._currentPage) + 1) : this.currentPage)
		const preserveStream = this._preserveVerifiedStreamOnNextLoad
		this._preserveVerifiedStreamOnNextLoad = false
		if (!accumulate) {
			this._invalidateRangeCache()
		}

		const querySignature = this._querySignature()
		if (!accumulate && (!preserveStream || options?.disableCache === true || (this._verifiedTreeStream && this._verifiedTreeStream.signature !== querySignature))) {
			this._invalidateVerifiedStream()
		}

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading = true
		this.error = null

		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		const needsPostVerification = !isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)

		const stableStringify = (val: unknown) => JSON.stringify(val === undefined ? "" : val)
		const expandedArray = Array.from(this.expandedNodes).sort()
		const key = [
			this.contextKey,
			targetPage,
			this.pageSize,
			stableStringify(this.filter),
			stableStringify(this.sortList),
			JSON.stringify(expandedArray),
			this.paginateBy
		].join('-')

		const treeParams = this._createTreeParams()
		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler!(
			targetPage,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			fetchOptions
		)

		try {
			if (!accumulate && !options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<unknown>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			if (!accumulate && this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
				const result = await fetchWithSSR<unknown>(key, fetcher, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			if (needsPostVerification) {
				const targetEnd = this.pageSize > 0 ? this.currentPage * this.pageSize : Number.POSITIVE_INFINITY
				const stream = await this._ensureVerifiedTreeCount(targetEnd, querySignature, {
					disableCache: options?.disableCache,
					signal: fetchOptions.signal
				})
				if (requestId !== this.latestRequestId) return

				const pageRows = this._getTreePageRows(stream, this.currentPage)
				const verifiedRowCount = this._getTreeVerifiedRowCount(stream)
				this.batchUpdates(() => {
					this.pageData = pageRows
					this.rowCount = verifiedRowCount
					this.initialLoad = false
				})
				return
			}

			const returnedData = await fetcher()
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
					if (querySignature !== this._querySignature()) return
					const merged = this.mergeUniqueRows(this.pageData, rows)
					this.batchUpdates(() => {
						this.applyAccumulatedPageData(merged, targetPage)
						this.rowCount = rowCount
						this.initialLoad = false
					})
				} else {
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

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		this.cancelPending()
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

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
			const stream = await this._ensureVerifiedTreeCount(effectiveEnd, sig, { sideChannel: true })
			if (this._querySignature() !== sig || this._verifiedTreeStream !== stream) {
				return []
			}
			const updatedRowCount = this._getTreeVerifiedRowCount(stream)
			if (updatedRowCount !== this._rowCount) {
				this.rowCount = updatedRowCount
			}
			const clampedEnd = Math.min(effectiveEnd, stream.visibleNodes.length)
			if (clampedEnd <= startIndex) return []
			return stream.visibleNodes.slice(startIndex, clampedEnd)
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
				(this._loadedQuerySignature === null || this._loadedQuerySignature === sig) &&
				this.pageData.length >= pEnd &&
				(page === 1 || (this._loadedThroughPage !== null && page <= this._loadedThroughPage))
			) {
				const existing = this.pageData.slice(pStart, pEnd)
				if (existing.length > 0 && existing.every(r => r !== undefined)) {
					this._rangeCache.set(page, existing)
					return existing
				}
			}
			if (this._inFlightRangePages.has(page)) {
				return this._inFlightRangePages.get(page)!
			}
			const promise = (async () => {
				const rows = await this.fetchPageForLoadMore(page)
				if (this._querySignature() !== sig || this._rangeCacheSignature !== sig) {
					return []
				}
				this._rangeCache.set(page, rows)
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

	override async loadMore(): Promise<void> {
		if (this._loading && this._activePageLoad && !this._loadMoreInFlight) {
			try {
				await this._activePageLoad
			} catch {
				// Errors from the originating load are handled by the loader
			}
		}
		if (!this.hasMore || this._loading || this._loadMoreInFlight) return
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (isServerNoDecrypt || !shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const nextPage = (this._loadedThroughPage ?? this._currentPage) + 1
			this._loadMoreInFlight = true
			this._isAccumulating = true
			try {
				await this.loadPageData({ page: nextPage, accumulate: true })
			} finally {
				this._isAccumulating = false
				this._loadMoreInFlight = false
			}
			return
		}
		const signature = this._querySignature()
		if (this._loadedQuerySignature !== null && this._loadedQuerySignature !== signature) return
		const nextPage = (this._loadedThroughPage ?? this._currentPage) + 1
		this._loadMoreInFlight = true
		try {
			const targetEnd = this._pageSize > 0 ? nextPage * this._pageSize : Number.POSITIVE_INFINITY
			const stream = await this._ensureVerifiedTreeCount(targetEnd, signature, { sideChannel: true })
			if (signature !== this._querySignature() || this._verifiedTreeStream !== stream) return
			const updatedRowCount = this._getTreeVerifiedRowCount(stream)
			if (updatedRowCount !== this._rowCount) {
				this.rowCount = updatedRowCount
			}
			const accumulated = this._pageSize > 0
				? (this.paginateBy === 'root'
					? getTreeRootsAndSlice(stream.visibleNodes, this.idKey, this.parentKey, 0, targetEnd).rows
					: stream.visibleNodes.slice(0, targetEnd))
				: stream.visibleNodes.slice()
			if (accumulated.length === 0 && this.pageData.length === 0) return
			this.applyAccumulatedPageData(accumulated, nextPage)
		} finally {
			this._loadMoreInFlight = false
		}
	}

	protected _loadMoreInFlight: boolean = false

	protected async fetchPageForLoadMore(page: number): Promise<TRow[]> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return []
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (!isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const sig = this._querySignature()
			const targetEnd = this.pageSize > 0 ? page * this.pageSize : Number.POSITIVE_INFINITY
			const stream = await this._ensureVerifiedTreeCount(targetEnd, sig, { sideChannel: true })
			if (this._querySignature() !== sig || this._verifiedTreeStream !== stream) {
				return []
			}
			const updatedRowCount = this._getTreeVerifiedRowCount(stream)
			if (updatedRowCount !== this._rowCount) {
				this.rowCount = updatedRowCount
			}
			return this._getTreePageRows(stream, page)
		}

		const treeParams = this._createTreeParams()
		const returnedData = await this.pageDataHandler(
			page,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			{ sideChannel: true }
		)
		if (!returnedData) return []
		const normalized = normalizeDataResult<TRow>(returnedData)
		let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
		if (this.encryption?.enabled && rows && rows.length > 0) {
			const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
			if (decrypted) rows = decRows
		}
		return rows
	}

	protected _unpaginatedCache: { sig: string; rows: TRow[] } | null = null

	override async fetchAll(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<TRow[]> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) {
			return []
		}
		const sig = this._querySignature()
		if (!options?.disableCache && this._unpaginatedCache && this._unpaginatedCache.sig === sig) {
			return this._unpaginatedCache.rows
		}

		const fetchAllId = ++this._fetchAllRequestId
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (!isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const stream = await this._ensureVerifiedTreeCount(Number.POSITIVE_INFINITY, sig, { sideChannel: true })
			if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || this._verifiedTreeStream !== stream || options?.signal?.aborted) {
				return []
			}
			const rows = stream.visibleNodes.slice()
			this._unpaginatedCache = { sig, rows }
			this._unpaginatedData = rows
			this.notify()
			return rows
		}

		const treeParams = this._createTreeParams()
		const returnedData = await this.pageDataHandler(
			1,
			0,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			{ sideChannel: true, disableCache: options?.disableCache, signal: options?.signal }
		)
		if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || options?.signal?.aborted) {
			return []
		}
		if (!returnedData) return []
		const normalized = normalizeDataResult<TRow>(returnedData)
		let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
		if (this.encryption?.enabled && rows && rows.length > 0) {
			const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
			if (decrypted) rows = decRows
		}
		if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || options?.signal?.aborted) {
			return []
		}
		this._unpaginatedCache = { sig, rows }
		this._unpaginatedData = rows
		this.notify()
		return rows
	}

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}

	// ============================================
	// Expand/Collapse API
	// ============================================

	toggleNode(nodeId: string | number): void {
		if (this.expandedNodes.has(nodeId)) {
			this.expandedNodes.delete(nodeId)
		} else {
			this.expandedNodes.add(nodeId)
		}
		this._invalidateUnpaginatedData()
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	expand(nodeId: string | number): void {
		this.expandedNodes.add(nodeId)
		this._invalidateUnpaginatedData()
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	collapse(nodeId: string | number): void {
		this.expandedNodes.delete(nodeId)
		this._invalidateUnpaginatedData()
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	collapseAll(): void {
		this.expandedNodes.clear()
		this._invalidateUnpaginatedData()
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	isExpanded(nodeId: string | number): boolean {
		const isToggled = this.expandedNodes.has(nodeId)
		return this.expandedByDefault ? !isToggled : isToggled
	}
}
