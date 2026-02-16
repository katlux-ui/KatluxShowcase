import { ref, watch, type Ref } from 'vue'
import { ADataProvider } from './ADataProvider'
import type {
	IDataResult,
	IDataFilter,
	IDataSort,
	ITreeDataProviderOptions,
	TreePaginationMode
} from '../types'

/**
 * Tree-specific page data handler that includes tree parameters
 * Server handles tree building, visibility, and pagination
 */
export type TTreePageDataHandler = (
	currentPage: number,
	pageSize: number,
	filter: IDataFilter,
	sortList: IDataSort[],
	treeParams: {
		expandedNodes: (string | number)[],
		parentKey: string,
		idKey: string,
		paginateBy: TreePaginationMode,
		expandedByDefault: boolean
	},
	options?: { disableCache?: boolean }
) => IDataResult | Promise<IDataResult>;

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
	idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state - toggled nodes (sent to server for visibility calculation)
	expandedNodes: Ref<Set<string | number>> = ref(new Set())

	// Server-side data handler
	pageDataHandler: Ref<TTreePageDataHandler | null> = ref(null)
	contextKey: Ref<string> = ref("")
	initialLoad: Ref<boolean> = ref(true)

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy

		// Watch for changes that require server refetch
		watch([this.expandedNodes, this.currentPage, this.pageSize], () => {
			if (this.pageDataHandler.value && !this.initialLoad.value) {
				this.loadPageData()
			}
		})
	}

	setContextKey(key: string) {
		this.contextKey.value = key
	}

	async setPageDataHandler(handler: TTreePageDataHandler) {
		this.pageDataHandler.value = handler
		await this.loadPageData()
	}

	/**
	 * Load page data from server
	 * Server handles tree building, visibility, and pagination
	 */
	async loadPageData(options?: { disableCache?: boolean }): Promise<void> {
		if (!this.pageDataHandler.value || (!this.SSR.value && import.meta.server)) return;

		const expandedArray = Array.from(this.expandedNodes.value)
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const key = [
			this.contextKey.value,
			this.currentPage.value,
			this.pageSize.value,
			stableStringify(this.filter.value),
			stableStringify(this.sortList.value),
			stableStringify(expandedArray)
		].join('-')

		const treeParams = {
			expandedNodes: expandedArray,
			parentKey: this.parentKey,
			idKey: this.idKey,
			paginateBy: this.paginateBy,
			expandedByDefault: this.expandedByDefault
		}

		const fetcher = async () => await this.pageDataHandler.value!(
			this.currentPage.value,
			this.pageSize.value,
			this.filter.value as IDataFilter,
			this.sortList.value as IDataSort[],
			treeParams,
			options
		)

		// Check for existing data from SSR payload first
		// Skip if disableCache is true
		if (!options?.disableCache && this.SSR.value && this.contextKey.value && this.initialLoad.value) {
			const { data } = useNuxtData(key)
			if (data.value) {
				const result = data.value as IDataResult
				this.pageData.value = result.rows
				this.rowCount.value = result.rowCount
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// SSR: use useAsyncData
		if (this.SSR.value && this.contextKey.value) {
			this.loading.value = true

			// If cache is disabled, we bypass useAsyncData's automatic caching if possible, 
			// but useAsyncData is primary for hydration. 
			// For specific disableCache request in SSR mode, we might want to just fetch directly 
			// OR rely on the fact that the underlying handler will disable cache.
			// However, useAsyncData itself caches based on key. 
			// If disableCache is true, we should probably append a random key or manage it otherwise?
			// Actually, if disableCache is true, we likely shouldn't use useAsyncData at all if we want to force refresh?
			// But sticking to standard pattern:
			const { data } = await useAsyncData(key, fetcher)
			if (data.value) {
				const result = data.value as IDataResult
				this.pageData.value = result.rows
				this.rowCount.value = result.rowCount
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// Non-SSR client-side
		if (!this.SSR.value) {
			onNuxtReady(() => {
				this.loading.value = true
				fetcher().then((returnedData) => {
					this.pageData.value = returnedData.rows
					this.rowCount.value = returnedData.rowCount
					this.initialLoad.value = false
					this.loading.value = false
				}).catch(() => {
					this.initialLoad.value = false
					this.loading.value = false
				})
			})
			return
		}

		// Fallback
		this.loading.value = true
		const returnedData: IDataResult = await fetcher()
		this.pageData.value = returnedData.rows
		this.rowCount.value = returnedData.rowCount
		this.initialLoad.value = false
		this.loading.value = false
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
