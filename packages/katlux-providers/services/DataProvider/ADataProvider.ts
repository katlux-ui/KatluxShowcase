import type { TDataRow, IDataFilter, IDataSort, IDataProviderOptions, TDataProviderListener, TUnsubscribe } from '../types'
import { useDebounce } from '../utils/debounce'
import { getPlatformApp, getAppRoute, getAppRouter } from '../hydration'

// DataProvider abstract class
export abstract class ADataProvider<TRow = TDataRow> {
	idKey: string = 'id'
	pageData: TRow[] = []
	protected _rowCount: number = 0
	get rowCount(): number {
		return this._rowCount
	}
	set rowCount(val: number) {
		if (this._rowCount !== val) {
			this._rowCount = val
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
		this.notify()
	}

	protected _selectAll: boolean = false
	get selectAll(): boolean {
		return this._selectAll
	}
	set selectAll(val: boolean) {
		if (this._selectAll !== val) {
			this._selectAll = val
			this.notify()
		}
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

	private _listeners: Set<TDataProviderListener<any>> = new Set()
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
		} else {
			try {
				this.context = getPlatformApp()
			} catch {
				// Outside app context
			}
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
		} finally {
			this._isNotifying = false
			if (this._pendingNotify && this._batchDepth === 0) {
				this._pendingNotify = false
				this.notify()
			}
		}
	}

	getState() {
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

	setFilter(filter: IDataFilter | null, immediate: boolean = false) {
		this._filter = filter
		this._currentPage = 1
		if (immediate) {
			this._debouncedFilterLoad?.cancel?.()
			this.loadPageData()
		} else {
			this._debouncedFilterLoad()
		}
	}

	setSortList(sortList: IDataSort[], immediate: boolean = false) {
		this._sortList = sortList
		this._currentPage = 1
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

	setPageSize(pageSize: number) {
		this._pageSize = pageSize
		this._currentPage = 1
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
