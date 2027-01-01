import { ADataProvider } from './ADataProvider'
import type {
	IDataSort,
	ITreeDataProviderOptions,
	TreePaginationMode,
	TTreePageDataHandler,
	TDataRow,
	ITreeDataProvider,
	IProviderEncryptionOptions,
	IRowCountMeta
} from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'
import { CLruMap } from './dataProviderHelpers/CLruMap'
import {
	computeCandidateRefillWaveSize,
	DEFAULT_CANDIDATE_REFILL_CONCURRENCY,
	DEFAULT_MAX_CANDIDATE_REFILL_PAGES,
	getTreeRootsAndSlice,
	launchCandidateRefillWave,
	logCandidatePruningTelemetry,
	MAX_FETCH_ALL_CANDIDATE_PAGES,
	resolveCandidateRefillConcurrency,
	resolveMaxCandidateRefillPages,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from './candidateVerification'

const DEFAULT_RANGE_CACHE_MAX_PAGES = 50

/**
 * Server-side Tree Data Provider
 * 
 * Key difference from CTreeClientDataProvider:
 * - Tree structure, visibility, and pagination are handled SERVER-SIDE
 * - Client only sends expanded state to server
 * - Server returns already-paginated visible rows with __treeNode metadata
 * - Unpaginated rows are exposed via `unpaginatedData` / `allData` on `fetchAll()` without mutating `pageData`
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

	async setPageDataHandler(handler: TTreePageDataHandler<TRow>) {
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

	private latestRequestId = 0
	private abortController: AbortController | null = null
	private _rangeCache = new CLruMap<number, TRow[]>(DEFAULT_RANGE_CACHE_MAX_PAGES)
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
		lastFillCapped: boolean
		lastFillPagesFetched: number
		prefetchedPages: Map<number, unknown>
		inFlight: Promise<void> | null
	} | null = null
	private _preserveVerifiedStreamOnNextLoad: boolean = false
	private _fetchAllRequestId = 0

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

	private _countTreeItems(visibleNodes: TRow[]): number {
		if (this.paginateBy === 'root') {
			return getTreeRootsAndSlice(
				visibleNodes,
				this.idKey,
				this.parentKey,
				0,
				visibleNodes.length
			).rootCount
		}
		return visibleNodes.length
	}

	private _getTreeFilledItemCount(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>
	): number {
		return this._countTreeItems(stream.visibleNodes)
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

	private _getTreeVerifiedRowCountMeta(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>
	): IRowCountMeta {
		const verifiedCount = this._getTreeFilledItemCount(stream)
		const upperBound = this._getTreeVerifiedRowCount(stream)
		if (stream.exhausted) {
			return {
				accuracy: 'exact',
				verifiedCount,
				upperBound: verifiedCount,
				hasMore: false,
				refillCapped: false,
				refillPagesFetched: stream.lastFillPagesFetched
			}
		}
		return {
			accuracy: 'approximate',
			verifiedCount,
			upperBound,
			hasMore: true,
			refillCapped: stream.lastFillCapped,
			refillPagesFetched: stream.lastFillPagesFetched
		}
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

	private _verifyTreeBatchInto(
		target: {
			rawDecryptedNodes: TRow[]
			seenNodeIds: Set<unknown>
			visibleNodes: TRow[]
			discardedCount: number
		},
		rows: TRow[]
	): void {
		for (const row of rows) {
			if (row && typeof row === 'object') {
				const rowRec = row as Record<string, unknown>
				const nodeId = rowRec[this.idKey] ?? rowRec.id
				if (typeof nodeId === 'string' || typeof nodeId === 'number') {
					if (target.seenNodeIds.has(nodeId)) continue
					target.seenNodeIds.add(nodeId)
				}
			}
			target.rawDecryptedNodes.push(row)
		}
		const { verifiedRows } = verifyServerCandidateRows(
			target.rawDecryptedNodes,
			this.filter,
			this.encryption,
			{
				treeOptions: { idKey: this.idKey, parentKey: this.parentKey },
				contextLabel: this.constructor.name,
				logTelemetry: false
			}
		)
		target.visibleNodes = verifiedRows
		target.discardedCount = Math.max(0, target.rawDecryptedNodes.length - verifiedRows.length)
	}

	private _appendAndVerifyTreeBatch(
		stream: NonNullable<CTreeServerDataProvider<TRow>['_verifiedTreeStream']>,
		rows: TRow[]
	): void {
		this._verifyTreeBatchInto(stream, rows)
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
		options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean; initialPagesFetched?: number; maxPages?: number }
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
				lastFillCapped: false,
				lastFillPagesFetched: 0,
				prefetchedPages: new Map(),
				inFlight: null
			}
		}
		const stream = this._verifiedTreeStream
		if (options?.disableCache) {
			stream.prefetchedPages.clear()
		}
		const maxPages = options?.maxPages ?? resolveMaxCandidateRefillPages(this.maxCandidateRefillPages)
		const concurrency = resolveCandidateRefillConcurrency(this.candidateRefillConcurrency)
		let pagesFetched = Math.max(0, options?.initialPagesFetched ?? 0)
		let stoppedEarly = false

		while (
			!stream.exhausted &&
			this._getTreeFilledItemCount(stream) < targetCount &&
			pagesFetched < maxPages
		) {
			if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
				stoppedEarly = true
				break
			}
			if (stream.inFlight) {
				await stream.inFlight
				continue
			}

			const startPage = stream.nextServerPage
			const fetchSize = this.pageSize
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
						const bufferedValue = stream.prefetchedPages.get(startPage) as { rows?: TRow[]; rowCount?: number } | TRow[]
						const outcome: PromiseSettledResult<{ rows?: TRow[]; rowCount?: number } | TRow[]> = { status: 'fulfilled', value: bufferedValue }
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
					: launchCandidateRefillWave<{ rows?: TRow[]; rowCount?: number } | TRow[]>(
						startPage,
						waveSize,
						(serverPage, waveSignal) => this.pageDataHandler!(
							serverPage,
							fetchSize,
							this.filter,
							this.sortList as IDataSort[],
							this._createTreeParams(),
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

					const staged = {
						rawDecryptedNodes: stream.rawDecryptedNodes.slice(),
						seenNodeIds: new Set(stream.seenNodeIds),
						visibleNodes: stream.visibleNodes,
						discardedCount: stream.discardedCount
					}
					let stagedServerRowCount = stream.serverRowCount
					let stagedFetchedServerRows = stream.fetchedServerRows
					let stagedNextServerPage = stream.nextServerPage
					let stagedExhausted = false
					let stagedPagesFetched = 0
					let targetReached = false
					let lastProcessedIndex = -1

					for (let i = 0; i < wave.entries.length; i++) {
						const entry = wave.entries[i]
						const outcome = await entry.promise
						if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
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
						const legacyRecord = returnedData as { rows?: TRow[]; rowCount?: number }
						let rows: TRow[] = normalized ? normalized.rows : (legacyRecord.rows || [])
						const reportedRowCount: number = normalized ? normalized.rowCount : (legacyRecord.rowCount ?? 0)
						const rawBatchCount = rows.length

						if (stagedServerRowCount === null || reportedRowCount > 0) {
							stagedServerRowCount = reportedRowCount
						}
						const batchProgressCount = this.paginateBy === 'root'
							? getTreeRootsAndSlice(rows, this.idKey, this.parentKey, 0, rows.length).rootCount
							: rawBatchCount
						stagedFetchedServerRows += batchProgressCount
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
						if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
							wave.abortRemaining()
							stoppedEarly = true
							return
						}

						this._verifyTreeBatchInto(staged, rows)

						if (
							fetchSize <= 0 ||
							rawBatchCount === 0 ||
							(this.paginateBy !== 'root' && rawBatchCount < fetchSize) ||
							(this.paginateBy === 'root' && batchProgressCount < fetchSize) ||
							(stagedServerRowCount !== null && stagedServerRowCount > 0 && stagedFetchedServerRows >= stagedServerRowCount) ||
							stagedServerRowCount === 0
						) {
							stagedExhausted = true
							wave.abortRemaining()
							break
						}

						if (this._countTreeItems(staged.visibleNodes) >= targetCount) {
							targetReached = true
							break
						}
					}

					if (options?.signal?.aborted || this._querySignature() !== signature || this._verifiedTreeStream !== stream) {
						wave.abortRemaining()
						stoppedEarly = true
						return
					}

					// Atomic commit: update verified tree stream state only after all required pages in the wave succeed.
					stream.rawDecryptedNodes = staged.rawDecryptedNodes
					stream.seenNodeIds = staged.seenNodeIds
					stream.visibleNodes = staged.visibleNodes
					stream.discardedCount = staged.discardedCount
					stream.serverRowCount = stagedServerRowCount
					stream.fetchedServerRows = stagedFetchedServerRows
					stream.nextServerPage = stagedNextServerPage
					stream.exhausted = stagedExhausted
					pagesFetched += stagedPagesFetched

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

		if (!stoppedEarly && this._verifiedTreeStream === stream) {
			stream.lastFillPagesFetched = pagesFetched
			stream.lastFillCapped = !stream.exhausted && this._getTreeFilledItemCount(stream) < targetCount && pagesFetched >= maxPages
			this._flushTreeTelemetry(stream)
		}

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
	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return
		await this._runLoadPageData(options)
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
			const targetEnd = this.pageSize > 0 ? this.currentPage * this.pageSize : Number.POSITIVE_INFINITY
			const maxPages = resolveMaxCandidateRefillPages(this.maxCandidateRefillPages)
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
				lastFillCapped: false,
				lastFillPagesFetched: 1,
				prefetchedPages: new Map<number, unknown>(),
				inFlight: null as Promise<void> | null
			}
			this._appendAndVerifyTreeBatch(stream, rows)
			stream.lastFillCapped = !exhausted && this._getTreeFilledItemCount(stream) < targetEnd && maxPages <= 1
			this._flushTreeTelemetry(stream)
			this._verifiedTreeStream = stream

			const activeStream = !exhausted && this._getTreeFilledItemCount(stream) < targetEnd && maxPages > 1
				? await this._ensureVerifiedTreeCount(targetEnd, querySignature, { ...fetchOptions, initialPagesFetched: 1 })
				: stream
			if (requestId !== this.latestRequestId || fetchOptions.signal?.aborted) return
			const pageRows = this._getTreePageRows(activeStream, this.currentPage)
			const verifiedRowCount = this._getTreeVerifiedRowCount(activeStream)
			const verifiedRowCountMeta = this._getTreeVerifiedRowCountMeta(activeStream)
			this.batchUpdates(() => {
				this.pageData = pageRows
				this.rowCount = verifiedRowCount
				this.rowCountMeta = verifiedRowCountMeta
				this.initialLoad = false
			})
			return
		}

		this.batchUpdates(() => {
			this.pageData = rows
			this.rowCount = normalized.rowCount
			this.rowCountMeta = null
			this.initialLoad = false
		})
	}

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number }): Promise<void> {
		if (!this.pageDataHandler) return
		const targetPage = options?.page ?? this.currentPage
		const preserveStream = this._preserveVerifiedStreamOnNextLoad
		this._preserveVerifiedStreamOnNextLoad = false
		this._invalidateRangeCache()

		const querySignature = this._querySignature()
		if (!preserveStream || options?.disableCache === true || (this._verifiedTreeStream && this._verifiedTreeStream.signature !== querySignature)) {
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
			if (!options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<unknown>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					await this._applySSRNormalizedResult(normalized, requestId, querySignature, needsPostVerification, fetchOptions)
					return
				}
			}

			if (this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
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
				if (requestId !== this.latestRequestId || fetchOptions.signal?.aborted) return

				const pageRows = this._getTreePageRows(stream, this.currentPage)
				const verifiedRowCount = this._getTreeVerifiedRowCount(stream)
				const verifiedRowCountMeta = this._getTreeVerifiedRowCountMeta(stream)
				this.batchUpdates(() => {
					this.pageData = pageRows
					this.rowCount = verifiedRowCount
					this.rowCountMeta = verifiedRowCountMeta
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

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		this.cancelPending()
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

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
			const stream = await this._ensureVerifiedTreeCount(effectiveEnd, sig, { sideChannel: true, signal: options?.signal })
			if (options?.signal?.aborted || this._querySignature() !== sig || this._verifiedTreeStream !== stream) {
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
				!this.loading &&
				!this.hasPendingDebounce &&
				!this.error &&
				page === this._currentPage &&
				this.pageData.length >= (pEnd - pStart)
			) {
				const existing = this.pageData.slice(0, pEnd - pStart)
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
				const rows = await this._fetchRangePage(page, signal)
				if (signal?.aborted || this._querySignature() !== sig || this._rangeCacheSignature !== sig) {
					return []
				}
				this._rangeCache.set(page, rows)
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

	protected async _fetchRangePage(page: number, signal?: AbortSignal): Promise<TRow[]> {
		if (signal?.aborted || !this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as { server?: boolean })?.server)) return []
		const isServerNoDecrypt = typeof window === 'undefined' && this.encryption?.decryptOnSSR !== true
		if (!isServerNoDecrypt && shouldPostVerifyServerFilter(this.filter, this.encryption)) {
			const sig = this._querySignature()
			const targetEnd = this.pageSize > 0 ? page * this.pageSize : Number.POSITIVE_INFINITY
			const stream = await this._ensureVerifiedTreeCount(targetEnd, sig, { sideChannel: true, signal })
			if (signal?.aborted || this._querySignature() !== sig || this._verifiedTreeStream !== stream) {
				return []
			}
			const updatedRowCount = this._getTreeVerifiedRowCount(stream)
			const updatedMeta = this._getTreeVerifiedRowCountMeta(stream)
			this.batchUpdates(() => {
				if (updatedRowCount !== this._rowCount) {
					this.rowCount = updatedRowCount
				}
				this.rowCountMeta = updatedMeta
			})
			return this._getTreePageRows(stream, page)
		}

		const treeParams = this._createTreeParams()
		const returnedData = await this.pageDataHandler(
			page,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			signal ? { sideChannel: true, signal } : { sideChannel: true }
		)
		if (signal?.aborted || !returnedData) return []
		const normalized = normalizeDataResult<TRow>(returnedData)
		let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
		if (this.encryption?.enabled && rows && rows.length > 0) {
			const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as { apiUrl?: string }).apiUrl || this.contextKey, this.idKey)
			if (decrypted) rows = decRows
		}
		return rows
	}

	protected _unpaginatedCache: { sig: string; rows: TRow[] } | null = null

	/**
	 * Fetches the full unpaginated visible tree dataset from the server (e.g. for charts or exports).
	 * Passes `pageSize: 0` and `sideChannel: true` without mutating `pageData`, `currentPage`,
	 * `pageSize`, or `rowCount`. Populates `unpaginatedData` / `allData` and calls `notify()`.
	 */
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
			const stream = await this._ensureVerifiedTreeCount(Number.POSITIVE_INFINITY, sig, {
				sideChannel: true,
				maxPages: MAX_FETCH_ALL_CANDIDATE_PAGES,
				disableCache: options?.disableCache,
				signal: options?.signal
			})
			if (fetchAllId !== this._fetchAllRequestId || this._querySignature() !== sig || this._verifiedTreeStream !== stream || options?.signal?.aborted) {
				return []
			}
			const rows = stream.visibleNodes.slice()
			this._unpaginatedCache = { sig, rows }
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
