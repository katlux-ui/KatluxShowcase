import { ref, shallowRef, triggerRef, onScopeDispose, getCurrentScope, isRef, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import type { IDataFilter, IDataSort, TDataRow, IDataProviderState, IRowCountMeta } from '@katlux/providers'
import type {
	IDataProviderLike,
	IUseDataProviderOptions,
	IUseDataProviderReturn
} from '@katlux/toolkit/types'

export type { IUseDataProviderOptions, IUseDataProviderReturn } from '@katlux/toolkit/types'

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
	provider: MaybeRefOrGetter<IDataProviderLike | null | undefined>,
	options?: IUseDataProviderOptions<T>
): IUseDataProviderReturn<T> {
	// Helper to resolve the active provider instance whether passed as raw, Ref, or getter
	const resolveProvider = (): IDataProviderLike | null | undefined => {
		const resolved = typeof provider === 'function'
			? provider()
			: (isRef(provider) ? provider.value : provider)
		return resolved as IDataProviderLike | null | undefined
	}

	let activeProvider = resolveProvider()
	const activeProviderRef = shallowRef<IDataProviderLike | null | undefined>(activeProvider)

	// Helper to extract initial value whether it's a Ref or raw primitive/array
	const extractVal = <V>(prop: V | Ref<V> | { value?: V } | undefined | null, fallback: V): V => {
		if (prop === undefined || prop === null) return fallback
		if (isRef(prop)) {
			return prop.value !== undefined ? prop.value : fallback
		}
		if (typeof prop === 'object' && 'value' in prop) {
			const val = (prop as { value?: V }).value
			return val !== undefined ? val : fallback
		}
		return prop as V
	}

	// Reactive Vue refs initialized from the active provider or provided external options
	const initialPageData = activeProvider ? extractVal<readonly unknown[]>(activeProvider.pageData, []) : []
	const pageData = shallowRef<T[]>(Array.isArray(initialPageData) ? (initialPageData as T[]) : [])
	const rowCount = ref<number>(activeProvider ? extractVal<number>(activeProvider.rowCount, 0) : 0)
	const isRowCountApproximate = ref<boolean>(activeProvider ? extractVal<boolean>(activeProvider.isRowCountApproximate, false) : false)
	const rowCountMeta = ref<IRowCountMeta | null>(activeProvider ? extractVal<IRowCountMeta | null>(activeProvider.rowCountMeta, null) : null)
	const currentPage = options?.currentPage || ref<number>(activeProvider ? extractVal<number>(activeProvider.currentPage, 1) : 1)
	const pageSize = options?.pageSize || ref<number>(activeProvider ? extractVal<number>(activeProvider.pageSize, 10) : 10)
	const loading = ref<boolean>(activeProvider ? extractVal<boolean>(activeProvider.loading, false) : false)
	const initialLoad = ref<boolean>(activeProvider ? extractVal<boolean>(activeProvider.initialLoad, false) : false)
	const error = ref<unknown>(activeProvider ? extractVal<unknown>(activeProvider.error as unknown, null) : null)
	const filter = options?.filter || ref<IDataFilter | null>(activeProvider ? extractVal<IDataFilter | null>(activeProvider.filter, null) : null)
	const sortList = options?.sortList || ref<IDataSort[]>(activeProvider ? [...extractVal<readonly IDataSort[]>(activeProvider.sortList, [])] : [])
	const fields = ref<string[]>(
		activeProvider && Array.isArray(activeProvider.fields) && activeProvider.fields.length > 0
			? [...activeProvider.fields]
			: (pageData.value.length > 0 && pageData.value[0] && typeof pageData.value[0] === 'object'
				? Object.keys(pageData.value[0] as object).filter(k => !k.startsWith('__'))
				: [])
	)
	const stateVersion = ref<number>(activeProvider ? extractVal(activeProvider.stateVersion, 0) : 0)
	const filterSortVersion = ref<number>(0)

	let isSyncingFromProvider = false
	let isSyncingToProvider = false

	const syncFromProvider = () => {
		if (!activeProvider) {
			pageData.value = []
			rowCount.value = 0
			isRowCountApproximate.value = false
			rowCountMeta.value = null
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
			const resolvedPageData = extractVal<readonly unknown[]>(activeProvider.pageData, [])
			pageData.value = Array.isArray(resolvedPageData) ? (resolvedPageData as T[]) : []
			if (Array.isArray(activeProvider.fields) && activeProvider.fields.length > 0) {
				fields.value = [...activeProvider.fields]
			} else if (pageData.value.length > 0 && pageData.value[0] && typeof pageData.value[0] === 'object') {
				fields.value = Object.keys(pageData.value[0] as object).filter(k => !k.startsWith('__'))
			} else {
				fields.value = []
			}
			rowCount.value = extractVal(activeProvider.rowCount, 0)
			isRowCountApproximate.value = extractVal(activeProvider.isRowCountApproximate, false)
			rowCountMeta.value = extractVal<IRowCountMeta | null>(activeProvider.rowCountMeta, null)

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
			try { unsubscribe() } catch { /* ignore unsubscribe errors on provider swap */ }
			unsubscribe = null
		}
		if (activeProvider && typeof activeProvider.subscribe === 'function') {
			const sub = activeProvider.subscribe(() => {
				syncFromProvider()
			})
			unsubscribe = typeof sub === 'function' ? sub : null
		}
	}

	attachListener()
	syncFromProvider()

	if (getCurrentScope()) {
		onScopeDispose(() => {
			if (unsubscribe) {
				try { unsubscribe() } catch { /* ignore unsubscribe errors on scope dispose */ }
				unsubscribe = null
			}
			try {
				activeProvider?.cancelPending?.()
			} catch { /* ignore cancellation errors on scope dispose */ }
		})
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
			const prop = activeProvider.currentPage
			if (isRef(prop)) {
				prop.value = page
			} else if (prop !== null && typeof prop === 'object' && 'value' in prop) {
				(prop as { value: number }).value = page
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
			const prop = activeProvider.pageSize
			if (isRef(prop)) {
				prop.value = size
			} else if (prop !== null && typeof prop === 'object' && 'value' in prop) {
				(prop as { value: number }).value = size
			} else {
				activeProvider.pageSize = size
			}
		}
		pageSize.value = size
	}

	const setFilter = (f: IDataFilter | null, immediate: boolean = false) => {
		if (!activeProvider) return
		let res: void | Promise<void> = undefined
		if (typeof activeProvider.setFilter === 'function') {
			res = activeProvider.setFilter(f, immediate)
		} else if ('filter' in activeProvider) {
			const prop = activeProvider.filter
			if (isRef(prop)) {
				prop.value = f
			} else if (prop !== null && typeof prop === 'object' && 'value' in prop) {
				(prop as { value: IDataFilter | null }).value = f
			} else {
				activeProvider.filter = f
			}
		}
		filter.value = f
		return res
	}

	const setSortList = (s: IDataSort[], immediate: boolean = false) => {
		if (!activeProvider) return
		let res: void | Promise<void> = undefined
		if (typeof activeProvider.setSortList === 'function') {
			res = activeProvider.setSortList(s, immediate)
		} else if ('sortList' in activeProvider) {
			const prop = activeProvider.sortList
			if (isRef(prop)) {
				prop.value = s
			} else if (prop !== null && typeof prop === 'object' && 'value' in prop) {
				(prop as { value: IDataSort[] }).value = s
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
			return activeProvider.getState() as IDataProviderState<T>
		}
		return {
			pageData: pageData.value,
			rowCount: rowCount.value,
			isRowCountApproximate: isRowCountApproximate.value,
			rowCountMeta: rowCountMeta.value ?? undefined,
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
			activeProvider.setState(partial as Partial<IDataProviderState<unknown>>)
		} else {
			if (partial.currentPage !== undefined) setCurrentPage(partial.currentPage)
			if (partial.pageSize !== undefined) setPageSize(partial.pageSize)
			if (partial.filter !== undefined) setFilter(partial.filter)
			if (partial.sortList !== undefined) setSortList(partial.sortList)
		}
	}

	return {
		get rawProvider() {
			return activeProviderRef.value as IDataProviderLike
		},
		pageData,
		rowCount,
		isRowCountApproximate,
		rowCountMeta,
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
