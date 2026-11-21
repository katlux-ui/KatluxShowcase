import { ref, shallowRef, triggerRef, onScopeDispose, isRef, watch, type Ref, type WritableComputedRef } from 'vue'
import type { IDataFilter, IDataSort, TDataRow, IDataProviderState } from '@katlux/providers'

export interface IUseDataProviderOptions<TRow = any> {
	currentPage?: Ref<number> | WritableComputedRef<number>
	pageSize?: Ref<number> | WritableComputedRef<number>
	filter?: Ref<IDataFilter | null> | WritableComputedRef<IDataFilter | null>
	sortList?: Ref<IDataSort[]> | WritableComputedRef<IDataSort[]>
}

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
	fields: Ref<string[]>
	stateVersion: Ref<number>
	filterSortVersion: Ref<number>
	setCurrentPage: (page: number) => void
	setPageSize: (size: number) => void
	setFilter: (filter: IDataFilter | null, immediate?: boolean) => void | Promise<void>
	setSortList: (sortList: IDataSort[], immediate?: boolean) => void | Promise<void>
	refresh: (hardRefresh?: boolean) => Promise<void>
	loadPageData: (options?: { disableCache?: boolean }) => Promise<void> | void
	getState: () => IDataProviderState<T>
	setState: (partial: Partial<IDataProviderState<T>>) => void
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
 * - Supports external reactive bindings (e.g. Pinia stores, route query) via options.
 * - Bidirectional synchronization with recursion-guard protection.
 * - Cleans up listeners automatically with onScopeDispose (zero SSR memory leaks).
 */
export function useDataProvider<T = TDataRow>(
	provider: any | Ref<any> | (() => any),
	options?: IUseDataProviderOptions<T>
): IUseDataProviderReturn<T> {
	// Helper to resolve the active provider instance whether passed as raw, Ref, or getter
	const resolveProvider = () => {
		if (typeof provider === 'function') return provider()
		return isRef(provider) ? provider.value : provider
	}

	let activeProvider = resolveProvider()
	const activeProviderRef = shallowRef<any>(activeProvider)

	// Helper to extract initial value whether it's a Ref or raw primitive/array
	const extractVal = (prop: any, fallback: any) => {
		if (prop === undefined || prop === null) return fallback
		if (isRef(prop) || (typeof prop === 'object' && 'value' in prop)) {
			return prop.value !== undefined ? prop.value : fallback
		}
		return prop
	}

	// Reactive Vue refs initialized from the active provider or provided external options
	const pageData = shallowRef<T[]>(
		activeProvider
			? (activeProvider.pageData?.value !== undefined
				? activeProvider.pageData.value
				: (Array.isArray(activeProvider.pageData) ? activeProvider.pageData : extractVal(activeProvider.pageData, [])))
			: []
	)
	const rowCount = ref<number>(activeProvider ? extractVal(activeProvider.rowCount, 0) : 0)
	const currentPage = options?.currentPage || ref<number>(activeProvider ? extractVal(activeProvider.currentPage, 1) : 1)
	const pageSize = options?.pageSize || ref<number>(activeProvider ? extractVal(activeProvider.pageSize, 10) : 10)
	const loading = ref<boolean>(activeProvider ? extractVal(activeProvider.loading, false) : false)
	const initialLoad = ref<boolean>(activeProvider ? extractVal(activeProvider.initialLoad, false) : false)
	const error = ref<any>(activeProvider ? extractVal(activeProvider.error, null) : null)
	const filter = options?.filter || ref<IDataFilter | null>(activeProvider ? extractVal(activeProvider.filter, null) : null)
	const sortList = options?.sortList || ref<IDataSort[]>(activeProvider ? extractVal(activeProvider.sortList, []) : [])
	const fields = ref<string[]>(
		activeProvider && Array.isArray(activeProvider.fields) && activeProvider.fields.length > 0
			? [...activeProvider.fields]
			: (pageData.value.length > 0 && pageData.value[0] ? Object.keys(pageData.value[0]).filter(k => !k.startsWith('__')) : [])
	)
	const stateVersion = ref<number>(activeProvider ? extractVal(activeProvider.stateVersion, 0) : 0)
	const filterSortVersion = ref<number>(0)

	let isSyncingFromProvider = false
	let isSyncingToProvider = false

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
			fields.value = []
			stateVersion.value++
			filterSortVersion.value++
			return
		}

		isSyncingFromProvider = true
		try {
			stateVersion.value++
			pageData.value = activeProvider.pageData?.value !== undefined
				? activeProvider.pageData.value
				: (Array.isArray(activeProvider.pageData) ? activeProvider.pageData : extractVal(activeProvider.pageData, []))
			if (Array.isArray(activeProvider.fields) && activeProvider.fields.length > 0) {
				fields.value = [...activeProvider.fields]
			} else if (pageData.value.length > 0 && pageData.value[0]) {
				fields.value = Object.keys(pageData.value[0]).filter(k => !k.startsWith('__'))
			} else {
				fields.value = []
			}
			rowCount.value = extractVal(activeProvider.rowCount, 0)

			const newPage = extractVal(activeProvider.currentPage, 1)
			if (currentPage.value !== newPage) {
				currentPage.value = newPage
			}

			const newSize = extractVal(activeProvider.pageSize, 10)
			if (pageSize.value !== newSize) {
				pageSize.value = newSize
			}

			loading.value = extractVal(activeProvider.loading, false)
			initialLoad.value = extractVal(activeProvider.initialLoad, false)
			error.value = extractVal(activeProvider.error, null)

			let filterOrSortChanged = false

			const newFilter = extractVal(activeProvider.filter, null)
			if (JSON.stringify(filter.value) !== JSON.stringify(newFilter)) {
				filter.value = newFilter ? (typeof newFilter === 'object' ? { ...newFilter } : newFilter) : null
				filterOrSortChanged = true
			}

			const newSort = extractVal(activeProvider.sortList, [])
			if (JSON.stringify(sortList.value) !== JSON.stringify(newSort)) {
				sortList.value = Array.isArray(newSort) ? [...newSort] : []
				filterOrSortChanged = true
			}

			if (filterOrSortChanged) {
				filterSortVersion.value++
			}

			triggerRef(pageData)
		} finally {
			isSyncingFromProvider = false
		}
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
	syncFromProvider()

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
				activeProviderRef.value = newProvider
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

	const setFilter = (f: IDataFilter | null, immediate: boolean = false) => {
		if (!activeProvider) return
		let res: any
		if (typeof activeProvider.setFilter === 'function') {
			res = activeProvider.setFilter(f, immediate)
		} else if ('filter' in activeProvider) {
			if (isRef(activeProvider.filter) || (typeof activeProvider.filter === 'object' && activeProvider.filter !== null && 'value' in activeProvider.filter)) {
				activeProvider.filter.value = f
			} else {
				activeProvider.filter = f
			}
		}
		filter.value = f
		return res
	}

	const setSortList = (s: IDataSort[], immediate: boolean = false) => {
		if (!activeProvider) return
		let res: any
		if (typeof activeProvider.setSortList === 'function') {
			res = activeProvider.setSortList(s, immediate)
		} else if ('sortList' in activeProvider) {
			if (isRef(activeProvider.sortList) || (typeof activeProvider.sortList === 'object' && activeProvider.sortList !== null && 'value' in activeProvider.sortList)) {
				activeProvider.sortList.value = s
			} else {
				activeProvider.sortList = s
			}
		}
		sortList.value = s
		return res
	}

	// Bi-directional synchronization: watch external options refs
	if (options?.currentPage) {
		if (options.currentPage.value !== undefined && options.currentPage.value !== extractVal(activeProvider?.currentPage, 1)) {
			setCurrentPage(options.currentPage.value)
		}
		watch(options.currentPage, (newVal) => {
			if (isSyncingFromProvider || isSyncingToProvider) return
			if (activeProvider && extractVal(activeProvider.currentPage, 1) !== newVal) {
				isSyncingToProvider = true
				try {
					setCurrentPage(newVal)
				} finally {
					isSyncingToProvider = false
				}
			}
		})
	}

	if (options?.pageSize) {
		if (options.pageSize.value !== undefined && options.pageSize.value !== extractVal(activeProvider?.pageSize, 10)) {
			setPageSize(options.pageSize.value)
		}
		watch(options.pageSize, (newVal) => {
			if (isSyncingFromProvider || isSyncingToProvider) return
			if (activeProvider && extractVal(activeProvider.pageSize, 10) !== newVal) {
				isSyncingToProvider = true
				try {
					setPageSize(newVal)
				} finally {
					isSyncingToProvider = false
				}
			}
		})
	}

	if (options?.filter) {
		if (options.filter.value !== undefined && options.filter.value !== null) {
			setFilter(options.filter.value)
		}
		watch(options.filter, (newVal) => {
			if (isSyncingFromProvider || isSyncingToProvider) return
			if (activeProvider && JSON.stringify(extractVal(activeProvider.filter, null)) !== JSON.stringify(newVal)) {
				isSyncingToProvider = true
				try {
					setFilter(newVal)
				} finally {
					isSyncingToProvider = false
				}
			}
		}, { deep: true })
	}

	if (options?.sortList) {
		if (options.sortList.value !== undefined && options.sortList.value.length > 0) {
			setSortList(options.sortList.value)
		}
		watch(options.sortList, (newVal) => {
			if (isSyncingFromProvider || isSyncingToProvider) return
			if (activeProvider && JSON.stringify(extractVal(activeProvider.sortList, [])) !== JSON.stringify(newVal)) {
				isSyncingToProvider = true
				try {
					setSortList(newVal)
				} finally {
					isSyncingToProvider = false
				}
			}
		}, { deep: true })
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

	const getState = (): IDataProviderState<T> => {
		if (activeProvider && typeof activeProvider.getState === 'function') {
			return activeProvider.getState()
		}
		return {
			pageData: pageData.value,
			rowCount: rowCount.value,
			currentPage: currentPage.value,
			pageSize: pageSize.value,
			loading: loading.value,
			initialLoad: initialLoad.value,
			error: error.value,
			filter: filter.value,
			sortList: sortList.value
		}
	}

	const setState = (partial: Partial<IDataProviderState<T>>) => {
		if (activeProvider && typeof activeProvider.setState === 'function') {
			activeProvider.setState(partial)
		} else {
			if (partial.currentPage !== undefined) setCurrentPage(partial.currentPage)
			if (partial.pageSize !== undefined) setPageSize(partial.pageSize)
			if (partial.filter !== undefined) setFilter(partial.filter)
			if (partial.sortList !== undefined) setSortList(partial.sortList)
		}
	}

	return {
		get rawProvider() {
			return activeProviderRef.value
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
		fields,
		stateVersion,
		filterSortVersion,
		setCurrentPage,
		setPageSize,
		setFilter,
		setSortList,
		refresh,
		loadPageData,
		getState,
		setState,
	}
}
