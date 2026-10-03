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
import { getPlatformApp, getAppRoute, getAppRouter } from '../hydration'

// DataProvider abstract class
export abstract class ADataProvider<TRow = TDataRow> {
	idKey: string = 'id'
	protected _pageData: TRow[] = []
	get pageData(): TRow[] {
		return this._pageData
	}
	set pageData(val: TRow[]) {
		this._pageData = Array.isArray(val) ? val : []
		this._pendingChangedKeys.add('pageData')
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

	urlPageParam: string = ''

	protected _selectedRows: TRow[] = []
	get selectedRows(): TRow[] {
		return this._selectedRows
	}
	set selectedRows(val: TRow[]) {
		this._selectedRows = Array.isArray(val) ? val : []
		this._pendingChangedKeys.add('selectedRows')
		this.notify()
	}

	protected _selectAll: boolean = false
	get selectAll(): boolean {
		return this._selectAll
	}
	set selectAll(val: boolean) {
		if (this._selectAll !== val) {
			this._selectAll = val
			this._pendingChangedKeys.add('selectAll')
			this.notify()
		}
	}

	getSelectedRows(): TRow[] {
		return this._selectAll ? this.pageData : this._selectedRows
	}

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
		if (this._rowCount <= 0) return false
		return (this._currentPage * this._pageSize) < this._rowCount
	}

	async nextPage(): Promise<void> {
		if (this.hasMore && !this._loading) {
			await this.setCurrentPage(this._currentPage + 1)
		}
	}

	async loadMore(): Promise<void> {
		await this.nextPage()
	}

	private _listeners: Set<TDataProviderListener<any>> = new Set()
	private _stateListeners: Set<TDataProviderStateChangeListener<TRow>> = new Set()
	private _pendingChangedKeys: Set<keyof IDataProviderState<TRow>> = new Set()
	private _debouncedFilterLoad: (() => void) & { cancel?: () => void }
	private _debouncedSortLoad: (() => void) & { cancel?: () => void }

	constructor(options?: IDataProviderOptions) {
		Object.defineProperty(this, '__v_skip', { value: true, enumerable: false })
		if (options?.idKey) {
			this.idKey = options.idKey
		}

		this._filter = options?.filter || null
		this._sortList = options?.sortList || []
		this._currentPage = options?.currentPage || 1
		this._pageSize = options?.pageSize !== undefined ? options.pageSize : 10
		this.initialLoad = options?.initialLoad !== undefined ? options.initialLoad : true
		this.SSR = options?.SSR || false
		this.deduplicate = options?.deduplicate !== undefined ? options.deduplicate : true
		this.urlPageParam = options?.urlPageParam || ''

		if (options?.context) {
			this.context = options.context
		}

		// URL-based pagination: read initial page from URL
		if (options?.urlPageParam && typeof window !== 'undefined') {
			try {
				const route = getAppRoute()
				if (route) {
					const pageFromUrl = route.query[options.urlPageParam]
					if (pageFromUrl) {
						const parsedPage = parseInt(pageFromUrl as string, 10)
						if (!isNaN(parsedPage) && parsedPage > 0) {
							this._currentPage = parsedPage
						}
					}
				}
			} catch {
				// Route not available
			}
		}

		const filterDebounceTime = typeof options?.filterDebounce === 'number' ? options.filterDebounce : 300
		const sortDebounceTime = typeof options?.sortDebounce === 'number' ? options.sortDebounce : 200

		this._debouncedFilterLoad = useDebounce(() => {
			this._currentPage = 1
			this._selectAll = false
			this._selectedRows = []
			this._pendingChangedKeys.add('selectAll')
			this._pendingChangedKeys.add('selectedRows')
			this.loadPageData()
		}, filterDebounceTime)

		this._debouncedSortLoad = useDebounce(() => {
			this._currentPage = 1
			this.loadPageData()
		}, sortDebounceTime)

		// Auto-bind public methods so destructuring never loses 'this'
		this.setFilter = this.setFilter.bind(this)
		this.setSortList = this.setSortList.bind(this)
		this.setCurrentPage = this.setCurrentPage.bind(this)
		this.setPageSize = this.setPageSize.bind(this)
		this.setSelectedRows = this.setSelectedRows.bind(this)
		this.setSelectAll = this.setSelectAll.bind(this)
		this.loadPageData = this.loadPageData.bind(this)
		this.refresh = this.refresh.bind(this)
		this.subscribe = this.subscribe.bind(this)
		this.batchUpdates = this.batchUpdates.bind(this)
		this.getState = this.getState.bind(this)
		this.setState = this.setState.bind(this)
		this.onStateChange = this.onStateChange.bind(this)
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
		try {
			this._listeners.forEach((listener) => {
				try {
					listener(this)
				} catch (e) {
					console.error('[Katlux Providers] Listener error:', e)
				}
			})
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
			selectedRows: this.selectedRows,
			selectAll: this.selectAll
		}
	}

	protected onFilterUpdated(): void {}
	protected onSortUpdated(): void {}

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
			if (partial.selectedRows !== undefined) {
				this._selectedRows = Array.isArray(partial.selectedRows) ? partial.selectedRows : []
				this._pendingChangedKeys.add('selectedRows')
			}
			if (partial.selectAll !== undefined && partial.selectAll !== this._selectAll) {
				this._selectAll = partial.selectAll
				this._pendingChangedKeys.add('selectAll')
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
			sortList: this._sortList,
			selectAll: this._selectAll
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

	setFilter(filter: IDataFilter | null, immediate: boolean = false) {
		this._filter = filter
		this.onFilterUpdated()
		this._currentPage = 1
		this._selectAll = false
		this._selectedRows = []
		this._pendingChangedKeys.add('filter')
		this._pendingChangedKeys.add('currentPage')
		this._pendingChangedKeys.add('selectAll')
		this._pendingChangedKeys.add('selectedRows')
		if (immediate) {
			this._debouncedFilterLoad?.cancel?.()
			this.loadPageData()
		} else {
			this._debouncedFilterLoad()
		}
	}

	setSortList(sortList: IDataSort[], immediate: boolean = false) {
		this._sortList = sortList
		this.onSortUpdated()
		this._currentPage = 1
		this._pendingChangedKeys.add('sortList')
		this._pendingChangedKeys.add('currentPage')
		if (immediate) {
			this._debouncedSortLoad?.cancel?.()
			this.loadPageData()
		} else {
			this._debouncedSortLoad()
		}
	}

	setCurrentPage(currentPage: number) {
		this._currentPage = currentPage
		this._selectAll = false
		this._pendingChangedKeys.add('currentPage')
		this._pendingChangedKeys.add('selectAll')
		this.loadPageData()

		// URL-based pagination: update URL when page changes (client-side only)
		if (typeof window !== 'undefined' && this.urlPageParam) {
			try {
				const router = getAppRouter()
				if (router) {
					const currentRoute = router.currentRoute?.value || getAppRoute()
					const currentQuery = { ...(currentRoute?.query || {}) }
					if (currentPage === 1) {
						delete currentQuery[this.urlPageParam]
					} else {
						currentQuery[this.urlPageParam] = String(currentPage)
					}
					router.replace({ query: currentQuery })
				}
			} catch {
				// Router not available
			}
		}
		this.notify()
	}

	setPageSize(pageSize: number, resetPage = true) {
		this._pageSize = pageSize
		if (resetPage) {
			this._currentPage = 1
			this._pendingChangedKeys.add('currentPage')
		}
		this._pendingChangedKeys.add('pageSize')
		this.loadPageData()
		this.notify()
	}

	setSelectedRows(rows: TRow[]) {
		this.selectedRows = rows
	}

	setSelectAll(val: boolean) {
		this.selectAll = val
	}

	abstract loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): void | Promise<void>

	async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData({ disableCache: hardRefresh });
	}

	cancelPending(): void {
		this._debouncedFilterLoad?.cancel?.()
		this._debouncedSortLoad?.cancel?.()
	}
}
