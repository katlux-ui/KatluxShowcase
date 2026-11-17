import type {
	TDataRow,
	IDataFilter,
	IDataSort,
	IDataProviderOptions,
	TDataProviderListener,
	TUnsubscribe,
	IDataProviderState,
	IDataProviderSetStateOptions,
	TDataProviderStateChangeListener
} from '../types'
import { useDebounce } from '../utils/debounce'
import { getPlatformApp } from '../hydration'

// DataProvider abstract class
export abstract class ADataProvider<TRow = TDataRow> {
	idKey: string = 'id'
	locale?: string
	protected _pageData: TRow[] = []
	get pageData(): TRow[] {
		return this._pageData
	}
	set pageData(val: TRow[]) {
		this._pageData = Array.isArray(val) ? val : []
		if (!this._applyingAccumulation) {
			// A regular (non-loadMore) page assignment ends any accumulation session and
			// records which query (filter/sort/pageSize) the displayed rows belong to.
			this._loadedThroughPage = null
			this._loadedQuerySignature = this._querySignature()
		}
		this._pendingChangedKeys.add('pageData')
		this.notify()
	}

	/**
	 * Highest page appended through loadMore() during the current accumulation session.
	 * null when not accumulating (the displayed rows correspond to `currentPage`).
	 * loadMore() never mutates `currentPage`; it tracks progress here instead.
	 */
	protected _loadedThroughPage: number | null = null
	/** Query signature (filter/sort/pageSize) that the currently displayed rows were loaded for. */
	protected _loadedQuerySignature: string | null = null
	/** True while loadMore() is assigning accumulated rows to pageData. */
	protected _applyingAccumulation: boolean = false
	/** Guards against concurrent loadMore() invocations. */
	protected _loadMoreInFlight: boolean = false
	/** Active non-accumulating page load promise, awaited before loadMore() appends rows. */
	protected _activePageLoad: Promise<void> | null = null

	/** Stable signature of the query parameters that determine page contents. */
	protected _querySignature(): string {
		try {
			return JSON.stringify([this._filter ?? null, this._sortList ?? [], this._pageSize])
		} catch {
			return `${Date.now()}-${Math.random()}`
		}
	}

	/** Builds a stable fallback identity for rows lacking an id (field-content composite key). */
	protected _rowIdentity(row: unknown): unknown {
		if (!row || typeof row !== 'object') return `__value:${String(row)}`
		const record = row as Record<string, unknown>
		const idKey = this.idKey || 'id'
		const id = record[idKey] ?? record.id ?? record._id
		if (id !== undefined && id !== null) return id
		const node = record.__treeNode as Record<string, unknown> | undefined
		if (node && node.id !== undefined && node.id !== null) return node.id
		const content: Record<string, unknown> = {}
		for (const key of Object.keys(record).sort()) {
			if (key.startsWith('__')) continue
			const value = record[key]
			if (typeof value === 'function') continue
			content[key] = value
		}
		try {
			return `__content:${JSON.stringify(content)}`
		} catch {
			return row
		}
	}

	/**
	 * Appends incoming rows to existing rows, dropping duplicates. Rows without an explicit id are
	 * de-duplicated with a composite key derived from their field content, so re-delivered
	 * chunks never duplicate endlessly.
	 */
	protected mergeUniqueRows(existing: TRow[], incoming: TRow[]): TRow[] {
		const seen = new Set<unknown>()
		for (const row of existing) seen.add(this._rowIdentity(row))
		const merged = existing.slice()
		for (const row of incoming) {
			const identity = this._rowIdentity(row)
			if (seen.has(identity)) continue
			seen.add(identity)
			merged.push(row)
		}
		return merged
	}

	/** Assigns accumulated rows without ending the accumulation session. */
	protected applyAccumulatedPageData(rows: TRow[], loadedThroughPage: number): void {
		this._applyingAccumulation = true
		try {
			this.pageData = rows
		} finally {
			this._applyingAccumulation = false
		}
		this._loadedThroughPage = loadedThroughPage
	}

	/**
	 * Side-channel fetch of a single page used by the default loadMore() implementation.
	 * Must NOT mutate currentPage or pageData. Default: slice via resolveRangeRows().
	 */
	protected async fetchPageForLoadMore(page: number): Promise<TRow[]> {
		const size = this._pageSize
		if (size <= 0) return []
		return this.resolveRangeRows((page - 1) * size, page * size)
	}

	protected _fields: string[] = []
	get fields(): string[] {
		if (this._fields && this._fields.length > 0) {
			return this._fields
		}
		if (this._pageData && this._pageData.length > 0 && this._pageData[0]) {
			return Object.keys(this._pageData[0]).filter(k => !k.startsWith('__'))
		}
		return []
	}
	set fields(val: string[]) {
		this._fields = Array.isArray(val) ? [...val] : []
		this._pendingChangedKeys.add('fields')
		this.notify()
	}

	protected _rowCount: number = 0
	get rowCount(): number {
		return this._rowCount
	}
	set rowCount(val: number) {
		if (this._rowCount !== val) {
			this._rowCount = val
			this._pendingChangedKeys.add('rowCount')
			this.notify()
		}
	}

	protected _loading: boolean = false
	get loading(): boolean {
		return this._loading
	}
	set loading(val: boolean) {
		if (this._loading !== val) {
			this._loading = val
			this._pendingChangedKeys.add('loading')
			this.notify()
		}
	}

	protected _initialLoad: boolean = true
	get initialLoad(): boolean {
		return this._initialLoad
	}
	set initialLoad(val: boolean) {
		if (this._initialLoad !== val) {
			this._initialLoad = val
			this._pendingChangedKeys.add('initialLoad')
			this.notify()
		}
	}

	protected _error: any = null
	get error(): any {
		return this._error
	}
	set error(val: any) {
		if (this._error !== val) {
			this._error = val
			this._pendingChangedKeys.add('error')
			this.notify()
		}
	}

	SSR: boolean = false
	deduplicate: boolean = true
	context: any = null

	protected _currentPage: number = 1
	protected _pageSize: number = 10
	protected _filter: IDataFilter | null = null
	protected _sortList: IDataSort[] = []

	get currentPage(): number {
		return this._currentPage
	}
	set currentPage(page: number) {
		this.setCurrentPage(page)
	}

	get pageSize(): number {
		return this._pageSize
	}
	set pageSize(size: number) {
		this.setPageSize(size)
	}

	get filter(): IDataFilter | null {
		return this._filter
	}
	set filter(f: IDataFilter | null) {
		this.setFilter(f)
	}

	get sortList(): IDataSort[] {
		return this._sortList
	}
	set sortList(s: IDataSort[]) {
		this.setSortList(s)
	}

	get hasMore(): boolean {
		if (this._rowCount <= 0 || this._pageSize <= 0) return false
		const lastLoadedPage = this._loadedThroughPage ?? this._currentPage
		return (lastLoadedPage * this._pageSize) < this._rowCount
	}

	async nextPage(): Promise<void> {
		const hasNextPage = this._rowCount > 0 && this._pageSize > 0 && (this._currentPage * this._pageSize) < this._rowCount
		if (hasNextPage && !this._loading) {
			await this.setCurrentPage(this._currentPage + 1)
		}
	}

	/**
	 * Appends the next page to the displayed rows (infinite scroll / tree background expansion).
	 * Never mutates `currentPage`; progress is tracked in `_loadedThroughPage`. Results are discarded
	 * if the query (filter/sort/pageSize) changes while the request is in flight.
	 */
	async loadMore(): Promise<void> {
		if (this._loading && this._activePageLoad && !this._loadMoreInFlight) {
			try {
				await this._activePageLoad
			} catch {
				// Errors from the originating load are handled by the loader
			}
		}
		if (!this.hasMore || this._loading || this._loadMoreInFlight) return
		const signature = this._querySignature()
		// A filter/sort change is pending (e.g. debounced) — the displayed rows belong to the old
		// query, so appending a page offset of the new query would mix result sets.
		if (this._loadedQuerySignature !== null && this._loadedQuerySignature !== signature) return
		const nextPage = (this._loadedThroughPage ?? this._currentPage) + 1
		this._loadMoreInFlight = true
		try {
			const rows = await this.fetchPageForLoadMore(nextPage)
			if (signature !== this._querySignature()) return
			if (!Array.isArray(rows) || rows.length === 0) return
			this.applyAccumulatedPageData(this.mergeUniqueRows(this.pageData, rows), nextPage)
		} finally {
			this._loadMoreInFlight = false
		}
	}

	async prevPage(): Promise<void> {
		if (this._currentPage > 1 && !this._loading) {
			await this.setCurrentPage(this._currentPage - 1)
		}
	}

	protected _stateVersion: number = 0
	get stateVersion(): number {
		return this._stateVersion
	}

	private _listeners: Set<TDataProviderListener<any>> = new Set()
	private _stateListeners: Set<TDataProviderStateChangeListener<TRow>> = new Set()
	private _sortListeners: Set<(sortList: IDataSort[]) => void> = new Set()
	private _filterListeners: Set<(filter: IDataFilter | null) => void> = new Set()
	private _dataListeners: Set<(pageData: TRow[]) => void> = new Set()
	protected _pendingChangedKeys: Set<keyof IDataProviderState<TRow>> = new Set()
	protected _options?: IDataProviderOptions
	private _debouncedFilterLoad: (() => void) & { cancel?: () => void }
	private _debouncedSortLoad: (() => void) & { cancel?: () => void }

	constructor(options?: IDataProviderOptions) {
		this._options = options
		Object.defineProperty(this, '__v_skip', { value: true, enumerable: false })
		if (options?.idKey) {
			this.idKey = options.idKey
		}
		if (options?.locale) {
			this.locale = options.locale
		}
		if (options?.fields && Array.isArray(options.fields)) {
			this._fields = [...options.fields]
		}

		this._filter = options?.filter || null
		this._sortList = options?.sortList || []
		this._currentPage = options?.currentPage || 1
		this._pageSize = options?.pageSize !== undefined ? options.pageSize : 10
		this.initialLoad = options?.initialLoad !== undefined ? options.initialLoad : true
		this.SSR = options?.SSR || false
		this.deduplicate = options?.deduplicate !== undefined ? options.deduplicate : true

		if (options?.context) {
			this.context = options.context
		}

		const filterDebounceTime = typeof options?.filterDebounce === 'number' ? options.filterDebounce : 300
		const sortDebounceTime = typeof options?.sortDebounce === 'number' ? options.sortDebounce : 200

		this._debouncedFilterLoad = useDebounce(() => {
			this._currentPage = 1
			const res = this.loadPageData()
			if (res instanceof Promise) {
				res.finally(() => this.notify())
			} else {
				this.notify()
			}
		}, filterDebounceTime)

		this._debouncedSortLoad = useDebounce(() => {
			this._currentPage = 1
			const res = this.loadPageData()
			if (res instanceof Promise) {
				res.finally(() => this.notify())
			} else {
				this.notify()
			}
		}, sortDebounceTime)

		// Auto-bind public methods so destructuring never loses 'this'
		this.setFilter = this.setFilter.bind(this)
		this.setSortList = this.setSortList.bind(this)
		this.setCurrentPage = this.setCurrentPage.bind(this)
		this.setPageSize = this.setPageSize.bind(this)
		this.loadPageData = this.loadPageData.bind(this)
		this.refresh = this.refresh.bind(this)
		this.subscribe = this.subscribe.bind(this)
		this.batchUpdates = this.batchUpdates.bind(this)
		this.getState = this.getState.bind(this)
		this.setState = this.setState.bind(this)
		this.onStateChange = this.onStateChange.bind(this)
		this.onSortChanged = this.onSortChanged.bind(this)
		this.onFilterChanged = this.onFilterChanged.bind(this)
		this.onDataChanged = this.onDataChanged.bind(this)
		this.serializeState = this.serializeState.bind(this)
		this.deserializeState = this.deserializeState.bind(this)
		this.cancelPending = this.cancelPending.bind(this)
	}

	private _batchDepth: number = 0
	private _pendingNotify: boolean = false
	private _isNotifying: boolean = false

	/**
	 * Batches multiple state updates so notify() fires exactly once upon completion.
	 */
	batchUpdates<R>(fn: () => R): R {
		this._batchDepth++
		let isAsync = false
		try {
			const res = fn()
			if (res instanceof Promise || (res && typeof (res as any).then === 'function')) {
				isAsync = true
				return Promise.resolve(res).finally(() => {
					this._batchDepth = Math.max(0, this._batchDepth - 1)
					if (this._batchDepth === 0 && this._pendingNotify) {
						this._pendingNotify = false
						this.notify()
					}
				}) as unknown as R
			}
			return res
		} finally {
			if (!isAsync) {
				this._batchDepth = Math.max(0, this._batchDepth - 1)
				if (this._batchDepth === 0 && this._pendingNotify) {
					this._pendingNotify = false
					this.notify()
				}
			}
		}
	}

	subscribe(listener: TDataProviderListener<this>): TUnsubscribe {
		this._listeners.add(listener)
		return () => this._listeners.delete(listener)
	}

	notify(): void {
		if (this._batchDepth > 0) {
			this._pendingNotify = true
			return
		}

		if (this._isNotifying) {
			this._pendingNotify = true
			return
		}

		this._isNotifying = true
		this._stateVersion++
		try {
			this._listeners.forEach((listener) => {
				try {
					listener(this)
				} catch (e) {
					console.error('[Katlux Providers] Listener error:', e)
				}
			})
			if (this._sortListeners.size > 0 && this._pendingChangedKeys.has('sortList')) {
				this._sortListeners.forEach((listener) => {
					try {
						listener(this._sortList)
					} catch (e) {
						console.error('[Katlux Providers] Sort listener error:', e)
					}
				})
			}
			if (this._filterListeners.size > 0 && this._pendingChangedKeys.has('filter')) {
				this._filterListeners.forEach((listener) => {
					try {
						listener(this._filter)
					} catch (e) {
						console.error('[Katlux Providers] Filter listener error:', e)
					}
				})
			}
			if (this._dataListeners.size > 0 && this._pendingChangedKeys.has('pageData')) {
				this._dataListeners.forEach((listener) => {
					try {
						listener(this._pageData)
					} catch (e) {
						console.error('[Katlux Providers] Data listener error:', e)
					}
				})
			}
			if (this._stateListeners.size > 0) {
				const state = this.getState()
				const changed = Array.from(this._pendingChangedKeys)
				this._pendingChangedKeys.clear()
				this._stateListeners.forEach((listener) => {
					try {
						listener(state, changed)
					} catch (e) {
						console.error('[Katlux Providers] State listener error:', e)
					}
				})
			} else {
				this._pendingChangedKeys.clear()
			}
		} finally {
			this._isNotifying = false
			if (this._pendingNotify && this._batchDepth === 0) {
				this._pendingNotify = false
				this.notify()
			}
		}
	}

	onStateChange(listener: TDataProviderStateChangeListener<TRow>): TUnsubscribe {
		this._stateListeners.add(listener)
		return () => this._stateListeners.delete(listener)
	}

	onSortChanged(listener: (sortList: IDataSort[]) => void): TUnsubscribe {
		this._sortListeners.add(listener)
		return () => this._sortListeners.delete(listener)
	}

	onFilterChanged(listener: (filter: IDataFilter | null) => void): TUnsubscribe {
		this._filterListeners.add(listener)
		return () => this._filterListeners.delete(listener)
	}

	onDataChanged(listener: (pageData: TRow[]) => void): TUnsubscribe {
		this._dataListeners.add(listener)
		return () => this._dataListeners.delete(listener)
	}

	getState(): IDataProviderState<TRow> {
		return {
			pageData: this.pageData,
			rowCount: this.rowCount,
			currentPage: this._currentPage,
			pageSize: this._pageSize,
			loading: this.loading,
			initialLoad: this.initialLoad,
			error: this.error,
			filter: this._filter,
			sortList: this._sortList,
			fields: this.fields,
			stateVersion: this._stateVersion
		}
	}

	protected onFilterUpdated(): void { }
	protected onSortUpdated(): void { }

	setState(partial: Partial<IDataProviderState<TRow>>, options?: IDataProviderSetStateOptions): void {
		this.batchUpdates(() => {
			let needsLoad = false

			if (partial.pageSize !== undefined && partial.pageSize !== this._pageSize) {
				this._pageSize = partial.pageSize
				this._pendingChangedKeys.add('pageSize')
				needsLoad = true
			}
			if (partial.filter !== undefined && JSON.stringify(partial.filter) !== JSON.stringify(this._filter)) {
				this._filter = partial.filter
				this.onFilterUpdated()
				this._pendingChangedKeys.add('filter')
				needsLoad = true
			}
			if (partial.sortList !== undefined && JSON.stringify(partial.sortList) !== JSON.stringify(this._sortList)) {
				this._sortList = partial.sortList
				this.onSortUpdated()
				this._pendingChangedKeys.add('sortList')
				needsLoad = true
			}
			if (partial.currentPage !== undefined && partial.currentPage !== this._currentPage) {
				this._currentPage = partial.currentPage
				this._pendingChangedKeys.add('currentPage')
				needsLoad = true
			}
			if (partial.fields !== undefined && Array.isArray(partial.fields)) {
				this._fields = [...partial.fields]
				this._pendingChangedKeys.add('fields')
			}

			if (needsLoad) {
				if (options?.immediate) {
					this.cancelPending()
				}
				this.loadPageData()
			} else if (!options?.silent) {
				this.notify()
			}
		})
	}

	serializeState(): string {
		const state: Partial<IDataProviderState<TRow>> = {
			currentPage: this._currentPage,
			pageSize: this._pageSize,
			filter: this._filter,
			sortList: this._sortList
		}
		return JSON.stringify(state)
	}

	deserializeState(serialized: string | Partial<IDataProviderState<TRow>>, options?: IDataProviderSetStateOptions): void {
		if (!serialized) return
		let parsed: Partial<IDataProviderState<TRow>>
		if (typeof serialized === 'string') {
			try {
				parsed = JSON.parse(serialized)
			} catch (e) {
				console.error('[Katlux Providers] Failed to deserialize provider state:', e)
				return
			}
		} else {
			parsed = serialized
		}
		this.setState(parsed, options)
	}

	setFilter(filter: IDataFilter | null, immediate: boolean = false): void | Promise<void> {
		this._filter = filter
		this.onFilterUpdated()
		this._currentPage = 1
		this._pendingChangedKeys.add('filter')
		this._pendingChangedKeys.add('currentPage')
		if (immediate) {
			this._debouncedFilterLoad?.cancel?.()
			const res = this.loadPageData()
			if (res instanceof Promise) {
				return res.then(() => {
					this.notify()
				})
			}
			this.notify()
			return res
		} else {
			this.notify()
			this._debouncedFilterLoad()
		}
	}

	setSortList(sortList: IDataSort[], immediate: boolean = false): void | Promise<void> {
		this._sortList = sortList
		this._guardEncryptedSorting(sortList)
		this.onSortUpdated()
		this._currentPage = 1
		this._pendingChangedKeys.add('sortList')
		this._pendingChangedKeys.add('currentPage')
		if (immediate) {
			this._debouncedSortLoad?.cancel?.()
			const res = this.loadPageData()
			if (res instanceof Promise) {
				return res.then(() => {
					this.notify()
				})
			}
			this.notify()
			return res
		} else {
			this.notify()
			this._debouncedSortLoad()
		}
	}

	protected _guardEncryptedSorting(sortList: IDataSort[]): void {
		if (!sortList || sortList.length === 0) return
		const encryption = (this as any).encryption || this._options?.encryption
		if (!encryption || encryption.enabled === false || !Array.isArray(encryption.fields)) return

		const rangeBuckets = (encryption as any).rangeBuckets || (encryption as any).shadowBuckets
		const hasDecryptedCache = Boolean(encryption.decryptedCache)
		for (const sortItem of sortList) {
			if (sortItem?.field && encryption.fields.includes(sortItem.field)) {
				const hasShadowBucket = Boolean(rangeBuckets?.[sortItem.field])
				if (!hasShadowBucket && !hasDecryptedCache) {
					console.warn(
						`[Katlux Providers] Warning: Direct sorting on encrypted column "${sortItem.field}" is not supported without shadow buckets (TASK-031) or decryptedCache. Sorting AES-GCM ciphertexts produces non-deterministic or meaningless order.`
					)
				}
			}
		}
	}

	setCurrentPage(currentPage: number): void | Promise<void> {
		this._currentPage = currentPage
		this._pendingChangedKeys.add('currentPage')
		const result = this.loadPageData()
		if (result instanceof Promise) {
			return result.then(() => {
				this.notify()
			})
		}
		this.notify()
		return result
	}

	setPageSize(pageSize: number, resetPage = true): void | Promise<void> {
		this._pageSize = pageSize
		if (resetPage) {
			this._currentPage = 1
			this._pendingChangedKeys.add('currentPage')
		}
		this._pendingChangedKeys.add('pageSize')
		const result = this.loadPageData()
		if (result instanceof Promise) {
			return result.then(() => {
				this.notify()
			})
		}
		this.notify()
		return result
	}

	abstract loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): void | Promise<void>

	/**
	 * Fetches or returns the full unpaginated dataset (e.g. for charts, analytics, or bulk exports).
	 */
	fetchAll?(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<TRow[]>

	async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData({ disableCache: hardRefresh });
	}

	cancelPending(): void {
		this._debouncedFilterLoad?.cancel?.()
		this._debouncedSortLoad?.cancel?.()
	}

	/**
	 * Side-channel visible window slice resolution without reading or mutating currentPage or pageData.
	 */
	async resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0) return []
		const data = (this as any).allData || (this as any).pageData
		if (Array.isArray(data)) {
			return data.slice(startIndex, endIndex)
		}
		return []
	}

	getWindowRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		return this.resolveRangeRows(startIndex, endIndex)
	}
}
