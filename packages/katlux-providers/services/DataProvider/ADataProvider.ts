import type { TDataRow, IDataFilter, IDataSort, IDataProviderOptions, TDataProviderListener, TUnsubscribe } from '../types'
import { CompatRef, CompatArray } from '../utils/compatRef'
import { useDebounce } from '../utils/debounce'
import { getPlatformApp, getAppRoute, getAppRouter } from '../hydration'

// DataProvider abstract class
export abstract class ADataProvider {
	idKey: string = 'id'
	filter: CompatRef<IDataFilter | null>
	sortList: CompatRef<IDataSort[]>
	currentPage: CompatRef<number>
	pageSize: CompatRef<number>
	pageData: CompatArray<TDataRow>
	rowCount: CompatRef<number>
	loading: CompatRef<boolean>
	initialLoad: CompatRef<boolean>
	error: CompatRef<any>
	SSR: CompatRef<boolean>
	deduplicate: CompatRef<boolean>
	context: any = null

	get nuxtApp(): any {
		return this.context
	}
	set nuxtApp(val: any) {
		this.context = val
	}

	urlPageParam: CompatRef<string>
	selectedRows: CompatRef<any[]>
	selectAll: CompatRef<boolean>

	private _listeners: Set<TDataProviderListener<this>> = new Set()

	constructor(options?: IDataProviderOptions) {
		Object.defineProperty(this, '__v_skip', { value: true, enumerable: false })
		if (options?.idKey) {
			this.idKey = options.idKey
		}

		this.filter = new CompatRef<IDataFilter | null>(options?.filter || null)
		this.sortList = new CompatRef<IDataSort[]>(options?.sortList || [])
		this.currentPage = new CompatRef<number>(options?.currentPage || 1)
		this.pageSize = new CompatRef<number>(options?.pageSize !== undefined ? options.pageSize : 10)
		this.pageData = new CompatArray<TDataRow>([], () => this.notify())
		this.rowCount = new CompatRef<number>(0, () => this.notify())
		this.loading = new CompatRef<boolean>(false, () => this.notify())
		this.initialLoad = new CompatRef<boolean>(options?.initialLoad !== undefined ? options.initialLoad : true, () => this.notify())
		this.error = new CompatRef<any>(null, () => this.notify())
		this.SSR = new CompatRef<boolean>(options?.SSR || false)
		this.deduplicate = new CompatRef<boolean>(options?.deduplicate !== undefined ? options.deduplicate : true)
		this.urlPageParam = new CompatRef<string>(options?.urlPageParam || '')
		this.selectedRows = new CompatRef<any[]>([], () => this.notify())
		this.selectAll = new CompatRef<boolean>(false, () => this.notify())

		if (options?.context) {
			this.context = options.context
		} else if (options?.nuxtApp) {
			this.context = options.nuxtApp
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
							this.currentPage.value = parsedPage
						}
					}
				}
			} catch {
				// Route not available
			}
		}

		// Setup event-based reactivity triggers without Vue watch
		this.currentPage.setOnChange((newPage) => {
			this.loadPageData()

			// URL-based pagination: update URL when page changes (client-side only)
			if (typeof window !== 'undefined' && this.urlPageParam.value) {
				try {
					const router = getAppRouter()
					if (router) {
						const currentRoute = router.currentRoute?.value || getAppRoute()
						const currentQuery = { ...(currentRoute?.query || {}) }
						if (newPage === 1) {
							delete currentQuery[this.urlPageParam.value]
						} else {
							currentQuery[this.urlPageParam.value] = String(newPage)
						}
						router.replace({ query: currentQuery })
					}
				} catch {
					// Router not available
				}
			}
			this.notify()
		})

		this.pageSize.setOnChange(() => {
			this.currentPage.value = 1
			this.loadPageData()
			this.notify()
		})

		const debouncedFilterLoad = useDebounce(() => {
			this.currentPage.value = 1
			this.loadPageData()
			this.notify()
		}, 300)
		this.filter.setOnChange(() => debouncedFilterLoad())

		this.sortList.setOnChange(() => {
			this.currentPage.value = 1
			this.loadPageData()
			this.notify()
		})

		// Auto-bind public methods so destructuring never loses 'this'
		this.setFilter = this.setFilter.bind(this)
		this.setSortList = this.setSortList.bind(this)
		this.setCurrentPage = this.setCurrentPage.bind(this)
		this.setPageSize = this.setPageSize.bind(this)
		this.loadPageData = this.loadPageData.bind(this)
		this.refresh = this.refresh.bind(this)
		this.subscribe = this.subscribe.bind(this)
		this.notify = this.notify.bind(this)
		this.getState = this.getState.bind(this)
	}

	subscribe(listener: TDataProviderListener<this>): TUnsubscribe {
		this._listeners.add(listener)
		return () => this._listeners.delete(listener)
	}

	notify(): void {
		this._listeners.forEach((listener) => {
			try {
				listener(this)
			} catch (e) {
				console.error('[Katlux Providers] Listener error:', e)
			}
		})
	}

	getState() {
		return {
			pageData: [...this.pageData],
			rowCount: this.rowCount.value,
			currentPage: this.currentPage.value,
			pageSize: this.pageSize.value,
			loading: this.loading.value,
			initialLoad: this.initialLoad.value,
			error: this.error.value,
			filter: this.filter.value,
			sortList: [...this.sortList.value],
			selectedRows: [...this.selectedRows.value],
			selectAll: this.selectAll.value
		}
	}

	setFilter(filter: IDataFilter | null) {
		this.filter.value = filter
	}
	setSortList(sortList: IDataSort[]) {
		this.sortList.value = sortList
	}
	setCurrentPage(currentPage: number) {
		this.currentPage.value = currentPage
	}
	setPageSize(pageSize: number) {
		this.pageSize.value = pageSize
	}
	abstract loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): void | Promise<void>
	async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData({ disableCache: hardRefresh });
	}
}
