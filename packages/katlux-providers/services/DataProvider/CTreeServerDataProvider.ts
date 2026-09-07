import { ADataProvider } from './ADataProvider'
import { CompatRef } from '../utils/compatRef'
import type {
	IDataResult,
	IDataFilter,
	IDataSort,
	ITreeDataProviderOptions,
	TreePaginationMode,
	TTreePageDataHandler
} from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'

/**
 * Server-side Tree Data Provider
 * 
 * Key difference from CTreeClientDataProvider:
 * - Tree structure, visibility, and pagination are handled SERVER-SIDE
 * - Client only sends expanded state to server
 * - Server returns already-paginated visible rows with __treeNode metadata
 * - No allData - server handles everything
 */
export class CTreeServerDataProvider extends ADataProvider {
	// Tree configuration (sent to server)
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state - toggled nodes (sent to server for visibility calculation)
	expandedNodes: CompatRef<Set<string | number>>

	// Server-side data handler
	pageDataHandler: CompatRef<TTreePageDataHandler | null>
	contextKey: CompatRef<string>

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		this.expandedNodes = new CompatRef<Set<string | number>>(new Set(), () => {
			if (this.pageDataHandler.value && !this.initialLoad.value) {
				this.loadPageData()
			}
		})
		this.pageDataHandler = new CompatRef<TTreePageDataHandler | null>(null)
		this.contextKey = new CompatRef<string>("")

		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault !== undefined) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy
	}

	setContextKey(key: string) {
		this.contextKey.value = key
	}

	async setPageDataHandler(handler: TTreePageDataHandler) {
		this.pageDataHandler.value = handler
		await this.loadPageData()
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null

	/**
	 * Load page data from server
	 * Server handles tree building, visibility, and pagination
	 */
	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this.pageDataHandler.value || (!this.SSR.value && typeof window === 'undefined' && import.meta.server)) return

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading.value = true
		this.error.value = null

		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const expandedArray = Array.from(this.expandedNodes.value).sort()
		const key = [
			this.contextKey.value,
			this.currentPage.value,
			this.pageSize.value,
			stableStringify(this.filter.value),
			stableStringify(this.sortList.value),
			JSON.stringify(expandedArray),
			this.paginateBy
		].join('-')

		const treeParams = {
			expandedNodes: this.expandedNodes.value,
			parentKey: this.parentKey,
			idKey: this.idKey,
			paginateBy: this.paginateBy,
			expandedByDefault: this.expandedByDefault
		}

		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler.value!(
			this.currentPage.value,
			this.pageSize.value,
			this.filter.value as IDataFilter,
			this.sortList.value as IDataSort[],
			treeParams,
			fetchOptions
		)

		try {
			if (!options?.disableCache && this.SSR.value && this.contextKey.value && this.initialLoad.value) {
				const result = getSSRData<IDataResult>(key, this.context)
				if (result && result.rows && result.rows.length > 0) {
					if (requestId !== this.latestRequestId) return
					this.pageData.value = result.rows || []
					this.rowCount.value = result.rowCount ?? 0
					this.initialLoad.value = false
					return
				}
			}

			if (this.SSR.value && this.contextKey.value && !options?.disableCache && (import.meta.server || this.initialLoad.value)) {
				const result = await fetchWithSSR<IDataResult>(key, fetcher, this.context)
				if (result && result.rows && result.rows.length > 0) {
					if (requestId !== this.latestRequestId) return
					this.pageData.value = result.rows || []
					this.rowCount.value = result.rowCount ?? 0
					this.initialLoad.value = false
					return
				}
			}

			const returnedData: IDataResult = await fetcher()
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				this.pageData.value = returnedData.rows || []
				this.rowCount.value = returnedData.rowCount ?? 0
			}
			this.initialLoad.value = false
		} catch (err: any) {
			if (err?.name === 'AbortError') return
			if (requestId === this.latestRequestId) {
				this.error.value = err
				this.initialLoad.value = false
			}
		} finally {
			if (requestId === this.latestRequestId) {
				this.loading.value = false
				this.initialLoad.value = false
				this.notify()
			}
		}
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

	// ============================================
	// Expand/Collapse API
	// ============================================

	toggleNode(nodeId: string | number): void {
		if (this.expandedNodes.value.has(nodeId)) {
			this.expandedNodes.value.delete(nodeId)
		} else {
			this.expandedNodes.value.add(nodeId)
		}
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	expand(nodeId: string | number): void {
		this.expandedNodes.value.add(nodeId)
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	collapse(nodeId: string | number): void {
		this.expandedNodes.value.delete(nodeId)
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	collapseAll(): void {
		this.expandedNodes.value = new Set()
	}

	isExpanded(nodeId: string | number): boolean {
		const isToggled = this.expandedNodes.value.has(nodeId)
		return this.expandedByDefault ? !isToggled : isToggled
	}
}
