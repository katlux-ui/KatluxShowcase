import { ref, shallowRef, onScopeDispose, isRef, type Ref } from 'vue'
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
export function useDataProvider<T = TDataRow>(provider: any): IUseDataProviderReturn<T> {
	if (!provider) {
		const emptyArray = shallowRef<T[]>([])
		return {
			rawProvider: null,
			pageData: emptyArray,
			rowCount: ref(0),
			currentPage: ref(1),
			pageSize: ref(10),
			loading: ref(false),
			initialLoad: ref(false),
			error: ref(null),
			filter: ref(null),
			sortList: ref([]),
			selectedRows: ref([]),
			selectAll: ref(false),
			setCurrentPage: () => {},
			setPageSize: () => {},
			setFilter: () => {},
			setSortList: () => {},
			refresh: async () => {},
			loadPageData: () => {},
		}
	}

	// Helper to extract initial value whether it's a Ref or raw primitive/array
	const extractVal = (prop: any, fallback: any) => {
		if (prop === undefined || prop === null) return fallback
		if (isRef(prop) || (typeof prop === 'object' && 'value' in prop)) {
			return prop.value !== undefined ? prop.value : fallback
		}
		return prop
	}

	// Reactive Vue refs
	const pageData = shallowRef<T[]>(
		provider.pageData?.value !== undefined
			? provider.pageData.value
			: (Array.isArray(provider.pageData) ? provider.pageData : extractVal(provider.pageData, []))
	)
	const rowCount = ref<number>(extractVal(provider.rowCount, 0))
	const currentPage = ref<number>(extractVal(provider.currentPage, 1))
	const pageSize = ref<number>(extractVal(provider.pageSize, 10))
	const loading = ref<boolean>(extractVal(provider.loading, false))
	const initialLoad = ref<boolean>(extractVal(provider.initialLoad, false))
	const error = ref<any>(extractVal(provider.error, null))
	const filter = ref<IDataFilter | null>(extractVal(provider.filter, null))
	const sortList = ref<IDataSort[]>(extractVal(provider.sortList, []))
	const selectedRows = ref<any[]>(extractVal(provider.selectedRows, []))
	const selectAll = ref<boolean>(extractVal(provider.selectAll, false))

	const syncFromProvider = () => {
		pageData.value = provider.pageData?.value !== undefined
			? provider.pageData.value
			: (Array.isArray(provider.pageData) ? provider.pageData : extractVal(provider.pageData, []))
		rowCount.value = extractVal(provider.rowCount, 0)
		currentPage.value = extractVal(provider.currentPage, 1)
		pageSize.value = extractVal(provider.pageSize, 10)
		loading.value = extractVal(provider.loading, false)
		initialLoad.value = extractVal(provider.initialLoad, false)
		error.value = extractVal(provider.error, null)
		filter.value = extractVal(provider.filter, null)
		sortList.value = extractVal(provider.sortList, [])
		selectedRows.value = extractVal(provider.selectedRows, [])
		selectAll.value = extractVal(provider.selectAll, false)
	}

	// If provider supports standalone observer subscription:
	if (typeof provider.subscribe === 'function') {
		const unsubscribe = provider.subscribe(() => {
			syncFromProvider()
		})
		try {
			onScopeDispose(unsubscribe)
		} catch {
			// Outside effect scope (e.g. testing)
		}
	}

	const setCurrentPage = (page: number) => {
		if (typeof provider.setCurrentPage === 'function') {
			provider.setCurrentPage(page)
		} else if ('currentPage' in provider) {
			if (isRef(provider.currentPage) || (typeof provider.currentPage === 'object' && provider.currentPage !== null && 'value' in provider.currentPage)) {
				provider.currentPage.value = page
			} else {
				provider.currentPage = page
			}
		}
		currentPage.value = page
	}

	const setPageSize = (size: number) => {
		if (typeof provider.setPageSize === 'function') {
			provider.setPageSize(size)
		} else if ('pageSize' in provider) {
			if (isRef(provider.pageSize) || (typeof provider.pageSize === 'object' && provider.pageSize !== null && 'value' in provider.pageSize)) {
				provider.pageSize.value = size
			} else {
				provider.pageSize = size
			}
		}
		pageSize.value = size
	}

	const setFilter = (f: IDataFilter | null) => {
		if (typeof provider.setFilter === 'function') {
			provider.setFilter(f)
		} else if ('filter' in provider) {
			if (isRef(provider.filter) || (typeof provider.filter === 'object' && provider.filter !== null && 'value' in provider.filter)) {
				provider.filter.value = f
			} else {
				provider.filter = f
			}
		}
		filter.value = f
	}

	const setSortList = (s: IDataSort[]) => {
		if (typeof provider.setSortList === 'function') {
			provider.setSortList(s)
		} else if ('sortList' in provider) {
			if (isRef(provider.sortList) || (typeof provider.sortList === 'object' && provider.sortList !== null && 'value' in provider.sortList)) {
				provider.sortList.value = s
			} else {
				provider.sortList = s
			}
		}
		sortList.value = s
	}

	const refresh = async (hardRefresh: boolean = false) => {
		if (typeof provider.refresh === 'function') {
			await provider.refresh(hardRefresh)
		} else if (typeof provider.loadPageData === 'function') {
			await provider.loadPageData({ disableCache: hardRefresh })
		}
		syncFromProvider()
	}

	const loadPageData = (options?: { disableCache?: boolean }) => {
		if (typeof provider.loadPageData === 'function') {
			provider.loadPageData(options)
		}
		syncFromProvider()
	}

	return {
		rawProvider: provider,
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
