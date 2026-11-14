import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions, IProviderEncryptionOptions } from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'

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
	protected _isAccumulating: boolean = false
	protected _inFlightLoadMore: boolean = false

	get allData(): TRow[] {
		return this._allData
	}
	set allData(val: TRow[]) {
		this._allData = Array.isArray(val) ? val : []
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null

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
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	async setPageDataHandler(handler: TPageDataHandler<TRow>) {
		this.pageDataHandler = handler
		await this.loadPageData()
	}

	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number; accumulate?: boolean }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server)) return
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

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal; page?: number; accumulate?: boolean }): Promise<void> {
		if (!this.pageDataHandler) return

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
		const targetPage = options?.page ?? (accumulate ? ((this._loadedThroughPage ?? this._currentPage) + 1) : this.currentPage)

		// Stable key generation for SSR hydration
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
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
				const result = getSSRData<any>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows: TRow[] = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
						if (decrypted) rows = decRows
					}
					this.batchUpdates(() => {
						this._allData = rows
						this.pageData = rows
						this.rowCount = normalized.rowCount
						this.initialLoad = false
					})
					return
				}
			}

			// SSR hydration fetch
			if (!accumulate && this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
				const result = await fetchWithSSR<any>(key, fetcher, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows: TRow[] = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
						if (decrypted) rows = decRows
					}
					this.batchUpdates(() => {
						this._allData = rows
						this.pageData = rows
						this.rowCount = normalized.rowCount
						this.initialLoad = false
					})
					return
				}
			}

			// Standard fetch execution
			const returnedData: any = await fetcher()

			// Discard stale out-of-order responses
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				const rowCount: number = normalized ? normalized.rowCount : (returnedData.rowCount ?? 0)

				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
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
		} catch (err: any) {
			const isAbort = err?.name === 'AbortError' || err?.cause?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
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
		return super.hasMore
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
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server)) return []
		const result = await this.pageDataHandler(
			1,
			0,
			this.filter,
			this._sortList,
			{ ...options, sideChannel: true }
		)
		if (result) {
			const normalized = normalizeDataResult<TRow>(result)
			let rows: TRow[] = normalized ? normalized.rows : ((result as any).rows || [])
			if (this.encryption?.enabled && rows && rows.length > 0) {
				const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
				if (decrypted) rows = decRows
			}
			this._allData = rows
			this.notify()
			return rows
		}
		return []
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		this._currentPage = 1
		await this.loadPageData(hardRefresh ? { disableCache: true, page: 1 } : { page: 1 })
	}

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}
}
