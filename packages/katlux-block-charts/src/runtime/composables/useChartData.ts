import { shallowRef, ref, watch, onMounted, onUnmounted, onScopeDispose, getCurrentScope, getCurrentInstance, isRef, type Ref, type ShallowRef } from 'vue'
import type { ADataProvider } from '@katlux/providers'

export interface IChartDataContext<T = any> {
	items: ShallowRef<T[]>
	loading: Ref<boolean>
	error: Ref<string | null>
	reload: () => Promise<void>
}

export interface IUseChartDataOptions {
	/**
	 * When true (default for server providers with `fetchAll()`), automatically requests
	 * the full unpaginated dataset from server providers (e.g. by invoking `provider.fetchAll()`).
	 * Set to `false` to opt out and use paginated data only.
	 */
	fetchAll?: boolean
}

/**
 * Extracts item rows from a Katlux DataProvider instance.
 * Prioritizes complete unpaginated datasets (filteredData or allData)
 * so charts display all data points instead of being truncated to pageData (e.g. pageSize: 10).
 */
export function extractProviderItems<T = any>(
	provider?: ADataProvider | any
): T[] {
	if (!provider) return []

	const instance = isRef(provider) ? provider.value : provider
	if (!instance) return []

	const hasActiveFilter = Boolean(
		instance.filter && (
			(typeof instance.filter === 'object' && Object.keys(instance.filter).length > 0) ||
			(typeof instance.hasFilter === 'boolean' && instance.hasFilter) ||
			(typeof instance.hasFilter === 'function' && instance.hasFilter())
		)
	)

	// 1. Check sorted & mapped data (_rowMap or sortedData from client data providers)
	const rowMap = isRef((instance as any)._rowMap) ? (instance as any)._rowMap.value : (instance as any)._rowMap
	if (Array.isArray(rowMap)) {
		if (hasActiveFilter) {
			return rowMap as T[]
		}
		if (rowMap.length > 0) {
			return rowMap as T[]
		}
	}

	// 2. Check filteredData (unpaginated filtered dataset if _rowMap is absent)
	const filtered = isRef(instance.filteredData) ? instance.filteredData.value : instance.filteredData
	if (Array.isArray(filtered)) {
		if (hasActiveFilter) {
			// An active filter matched 0 rows -> return empty array rather than unfiltered allData
			return filtered as T[]
		}
		if (filtered.length > 0) {
			return filtered as T[]
		}
	}

	// 2. Check allData (unpaginated full dataset)
	const all = isRef(instance.allData) ? instance.allData.value : instance.allData
	if (Array.isArray(all) && all.length > 0) {
		// If there is an active filter and filtered was empty, do not fall back to allData
		if (hasActiveFilter && Array.isArray(filtered)) {
			return []
		}
		return all as T[]
	}

	// 3. Check accumulated _allData (accumulated dataset on server providers)
	const accumulated = isRef((instance as any)._allData) ? (instance as any)._allData.value : (instance as any)._allData
	if (Array.isArray(accumulated) && accumulated.length > 0) {
		if (hasActiveFilter && Array.isArray(filtered)) {
			return []
		}
		return accumulated as T[]
	}

	// 4. Fallback to pageData
	let raw = isRef(instance.pageData) ? instance.pageData.value : instance.pageData
	if (!raw) return []

	if (Array.isArray(raw)) {
		return raw as T[]
	}

	if (Array.isArray(raw.rows)) {
		return raw.rows as T[]
	}

	return []
}

/**
 * Provider-agnostic data watcher for Katlux chart components.
 * Consumes data through Katlux DataProvider instances (Server-side or Client-side).
 * Uses provider.subscribe() instead of Vue watch() so it works with __v_skip providers.
 *
 * For server providers (CFlatServerDataProvider, CAPIFlatServerDataProvider):
 * - By default, uses available full datasets (`allData`, `filteredData`, or accumulated `_allData`).
 * - If bound to a paginated server provider without accumulation, pass `{ fetchAll: true }`
 *   to trigger `provider.fetchAll()` (which requests `pageSize: 0` without overwriting table pagination),
 *   or enable accumulation on the provider via `provider.setAccumulating(true)`.
 */
export function useChartData<T = any>(
	dataProvider: Ref<ADataProvider | null | undefined> | ADataProvider | null | undefined,
	options?: IUseChartDataOptions
): IChartDataContext<T> {
	const items = shallowRef<T[]>([])
	const loading = ref(false)
	const error = ref<string | null>(null)

	const updateItems = () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (provider) {
			items.value = extractProviderItems<T>(provider)
			const rawLoading = provider.loading !== undefined
				? (isRef(provider.loading) ? provider.loading.value : ((provider as any).loading?.value ?? provider.loading))
				: false
			const rawInitial = provider.initialLoad !== undefined
				? (isRef(provider.initialLoad) ? provider.initialLoad.value : ((provider as any).initialLoad?.value ?? provider.initialLoad))
				: false
			loading.value = Boolean(rawLoading || rawInitial)
		} else {
			items.value = []
			loading.value = false
		}
	}

	let unsubscribe: (() => void) | null = null
	let lastQuerySignature = ''

	const getQuerySignature = (provider: any): string => {
		const filter = isRef(provider?.filter) ? provider.filter.value : provider?.filter
		const sortList = isRef(provider?.sortList) ? provider.sortList.value : provider?.sortList
		try {
			return JSON.stringify({ filter: filter ?? null, sortList: sortList ?? null })
		} catch {
			return ''
		}
	}

	const shouldFetchAll = (provider: any): boolean => {
		return options?.fetchAll !== false && Boolean(provider && typeof provider.fetchAll === 'function')
	}

	const triggerFetchAll = (provider: any) => {
		if (shouldFetchAll(provider)) {
			provider.fetchAll().then(() => updateItems()).catch(() => {})
		}
	}

	const setupSubscription = () => {
		if (unsubscribe) {
			unsubscribe()
			unsubscribe = null
		}
		const isServer = typeof window === 'undefined' || (typeof import.meta !== 'undefined' && Boolean((import.meta as any).server))
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		lastQuerySignature = getQuerySignature(provider)

		if (!isServer && provider?.subscribe) {
			// subscribe() is called by provider.notify() on every state mutation
			// (pageData, loading, rowCount, etc.) — no need to watch __v_skip properties.
			// Skip on SSR to prevent leaking subscriptions across server requests.
			unsubscribe = provider.subscribe(() => {
				const currentSignature = getQuerySignature(provider)
				if (shouldFetchAll(provider) && currentSignature !== lastQuerySignature) {
					lastQuerySignature = currentSignature
					triggerFetchAll(provider)
				}
				updateItems()
			})
		}
		triggerFetchAll(provider)
		updateItems()
	}

	if (isRef(dataProvider)) {
		watch(dataProvider, setupSubscription, { immediate: true })
	} else {
		setupSubscription()
	}

	if (getCurrentInstance()) {
		onMounted(updateItems)
		onUnmounted(() => {
			if (unsubscribe) {
				unsubscribe()
				unsubscribe = null
			}
		})
	}

	if (getCurrentScope()) {
		onScopeDispose(() => {
			if (unsubscribe) {
				unsubscribe()
				unsubscribe = null
			}
		})
	}

	const reload = async () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (!provider) return

		loading.value = true
		error.value = null

		try {
			if (shouldFetchAll(provider)) {
				await (provider as any).fetchAll()
			} else if (provider.refresh) {
				await provider.refresh()
			} else if (provider.loadPageData) {
				await provider.loadPageData()
			}
			updateItems()
		} catch (e: any) {
			error.value = e?.message ?? 'Failed to reload chart provider'
		} finally {
			loading.value = false
		}
	}

	return { items, loading, error, reload }
}
