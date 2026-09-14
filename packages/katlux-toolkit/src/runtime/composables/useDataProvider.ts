import { ref, shallowRef, onScopeDispose, isRef, watch, type Ref } from 'vue'
import type { IDataFilter, IDataSort, TDataRow } from '@katlux/providers'

export interface IUseDataProviderReturn<T = TDataRow> {
	rawProvider: any
	pageData: Ref<T[]>
	rowCount: Ref<number>
	currentPage: Ref<number>
	pageSize: Ref<number>
	loading: Ref<boolean>
	initialLoad: Ref<boolean>
	error: Ref<any>
	filter: Ref<IDataFilter | null>
	sortList: Ref<IDataSort[]>
	selectedRows: Ref<any[]>
	selectAll: Ref<boolean>
	setCurrentPage: (page: number) => void
	setPageSize: (size: number) => void
	setFilter: (filter: IDataFilter | null) => void
	setSortList: (sortList: IDataSort[]) => void
	refresh: (hardRefresh?: boolean) => Promise<void>
	loadPageData: (options?: { disableCache?: boolean }) => Promise<void> | void
}

/**
 * useDataProvider
 *
 * Idiomatic Vue 3 composable bridge for Katlux DataProviders.
 * Connects any standalone framework-agnostic ADataProvider (or legacy provider)
 * to Vue 3's reactivity system.
 *
 * Features:
 * - Subscribes to provider updates and syncs reactive refs automatically.
 * - Cleans up listeners automatically with onScopeDispose (zero SSR memory leaks).
 * - Bi-directional syncing for currentPage, pageSize, and filter.
 */
export function useDataProvider<T = TDataRow>(provider: any | Ref<any> | (() => any)): IUseDataProviderReturn<T> {
	// Helper to resolve the active provider instance whether passed as raw, Ref, or getter
	const resolveProvider = () => {
		if (typeof provider === 'function') return provider()
		return isRef(provider) ? provider.value : provider
	}

	let activeProvider = resolveProvider()

	// Helper to extract initial value whether it's a Ref or raw primitive/array
	const extractVal = (prop: any, fallback: any) => {
		if (prop === undefined || prop === null) return fallback
		if (isRef(prop) || (typeof prop === 'object' && 'value' in prop)) {
			return prop.value !== undefined ? prop.value : fallback
		}
		return prop
	}

	// Reactive Vue refs initialized from the active provider
	const pageData = shallowRef<T[]>(
		activeProvider
			? (activeProvider.pageData?.value !== undefined
				? activeProvider.pageData.value
				: (Array.isArray(activeProvider.pageData) ? activeProvider.pageData : extractVal(activeProvider.pageData, [])))
			: []
	)
	const rowCount = ref<number>(activeProvider ? extractVal(activeProvider.rowCount, 0) : 0)
	const currentPage = ref<number>(activeProvider ? extractVal(activeProvider.currentPage, 1) : 1)
	const pageSize = ref<number>(activeProvider ? extractVal(activeProvider.pageSize, 10) : 10)
	const loading = ref<boolean>(activeProvider ? extractVal(activeProvider.loading, false) : false)
	const initialLoad = ref<boolean>(activeProvider ? extractVal(activeProvider.initialLoad, false) : false)
	const error = ref<any>(activeProvider ? extractVal(activeProvider.error, null) : null)
	const filter = ref<IDataFilter | null>(activeProvider ? extractVal(activeProvider.filter, null) : null)
	const sortList = ref<IDataSort[]>(activeProvider ? extractVal(activeProvider.sortList, []) : [])
	const selectedRows = ref<any[]>(activeProvider ? extractVal(activeProvider.selectedRows, []) : [])
	const selectAll = ref<boolean>(activeProvider ? extractVal(activeProvider.selectAll, false) : false)

	const syncFromProvider = () => {
		if (!activeProvider) {
			pageData.value = []
			rowCount.value = 0
			currentPage.value = 1
			pageSize.value = 10
			loading.value = false
			initialLoad.value = false
			error.value = null
			filter.value = null
			sortList.value = []
			selectedRows.value = []
			selectAll.value = false
			return
		}

		pageData.value = activeProvider.pageData?.value !== undefined
			? activeProvider.pageData.value
			: (Array.isArray(activeProvider.pageData) ? activeProvider.pageData : extractVal(activeProvider.pageData, []))
		rowCount.value = extractVal(activeProvider.rowCount, 0)
		currentPage.value = extractVal(activeProvider.currentPage, 1)
		pageSize.value = extractVal(activeProvider.pageSize, 10)
		loading.value = extractVal(activeProvider.loading, false)
		initialLoad.value = extractVal(activeProvider.initialLoad, false)
		error.value = extractVal(activeProvider.error, null)
		filter.value = extractVal(activeProvider.filter, null)
		sortList.value = extractVal(activeProvider.sortList, [])
		selectedRows.value = extractVal(activeProvider.selectedRows, [])
		selectAll.value = extractVal(activeProvider.selectAll, false)
	}

	let unsubscribe: (() => void) | null = null

	const attachListener = () => {
		if (unsubscribe) {
			try { unsubscribe() } catch {}
			unsubscribe = null
		}
		if (activeProvider && typeof activeProvider.subscribe === 'function') {
			unsubscribe = activeProvider.subscribe(() => {
				syncFromProvider()
			})
		}
	}

	attachListener()

	try {
		onScopeDispose(() => {
			if (unsubscribe) {
				try { unsubscribe() } catch {}
				unsubscribe = null
			}
			try {
				activeProvider?.cancelPending?.()
			} catch {}
		})
	} catch {
		// Outside effect scope (e.g. testing)
	}

	// Watch for dynamic provider swaps when provider is a Ref or getter
	if (isRef(provider) || typeof provider === 'function') {
		watch(
			resolveProvider,
			(newProvider) => {
				activeProvider = newProvider
				attachListener()
				syncFromProvider()
			}
		)
	}

	const setCurrentPage = (page: number) => {
		if (!activeProvider) return
		if (typeof activeProvider.setCurrentPage === 'function') {
			activeProvider.setCurrentPage(page)
		} else if ('currentPage' in activeProvider) {
			if (isRef(activeProvider.currentPage) || (typeof activeProvider.currentPage === 'object' && activeProvider.currentPage !== null && 'value' in activeProvider.currentPage)) {
				activeProvider.currentPage.value = page
			} else {
				activeProvider.currentPage = page
			}
		}
		currentPage.value = page
	}

	const setPageSize = (size: number) => {
		if (!activeProvider) return
		if (typeof activeProvider.setPageSize === 'function') {
			activeProvider.setPageSize(size)
		} else if ('pageSize' in activeProvider) {
			if (isRef(activeProvider.pageSize) || (typeof activeProvider.pageSize === 'object' && activeProvider.pageSize !== null && 'value' in activeProvider.pageSize)) {
				activeProvider.pageSize.value = size
			} else {
				activeProvider.pageSize = size
			}
		}
		pageSize.value = size
	}

	const setFilter = (f: IDataFilter | null) => {
		if (!activeProvider) return
		if (typeof activeProvider.setFilter === 'function') {
			activeProvider.setFilter(f)
		} else if ('filter' in activeProvider) {
			if (isRef(activeProvider.filter) || (typeof activeProvider.filter === 'object' && activeProvider.filter !== null && 'value' in activeProvider.filter)) {
				activeProvider.filter.value = f
			} else {
				activeProvider.filter = f
			}
		}
		filter.value = f
	}

	const setSortList = (s: IDataSort[]) => {
		if (!activeProvider) return
		if (typeof activeProvider.setSortList === 'function') {
			activeProvider.setSortList(s)
		} else if ('sortList' in activeProvider) {
			if (isRef(activeProvider.sortList) || (typeof activeProvider.sortList === 'object' && activeProvider.sortList !== null && 'value' in activeProvider.sortList)) {
				activeProvider.sortList.value = s
			} else {
				activeProvider.sortList = s
			}
		}
		sortList.value = s
	}

	const refresh = async (hardRefresh: boolean = false) => {
		if (!activeProvider) return
		if (typeof activeProvider.refresh === 'function') {
			await activeProvider.refresh(hardRefresh)
		} else if (typeof activeProvider.loadPageData === 'function') {
			await activeProvider.loadPageData({ disableCache: hardRefresh })
		}
		syncFromProvider()
	}

	const loadPageData = (options?: { disableCache?: boolean }) => {
		if (!activeProvider) return
		if (typeof activeProvider.loadPageData === 'function') {
			activeProvider.loadPageData(options)
		}
		syncFromProvider()
	}

	return {
		get rawProvider() {
			return activeProvider
		},
		pageData,
		rowCount,
		currentPage,
		pageSize,
		loading,
		initialLoad,
		error,
		filter,
		sortList,
		selectedRows,
		selectAll,
		setCurrentPage,
		setPageSize,
		setFilter,
		setSortList,
		refresh,
		loadPageData,
	}
}
