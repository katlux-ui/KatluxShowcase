import { ref, watch, onMounted, getCurrentInstance, isRef, type Ref } from 'vue'
import type { ADataProvider } from '@katlux/providers'

export interface IChartDataContext<T = any> {
	items: Ref<T[]>
	loading: Ref<boolean>
	error: Ref<string | null>
	reload: () => Promise<void>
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

	// 1. Check filteredData (highest priority: unpaginated filtered dataset)
	const filtered = isRef(instance.filteredData) ? instance.filteredData.value : instance.filteredData
	if (Array.isArray(filtered) && filtered.length > 0) {
		return filtered as T[]
	}

	// 2. Check allData (unpaginated full dataset)
	const all = isRef(instance.allData) ? instance.allData.value : instance.allData
	if (Array.isArray(all) && all.length > 0) {
		return all as T[]
	}

	// 3. Fallback to pageData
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
 */
export function useChartData<T = any>(
	dataProvider: Ref<ADataProvider | null | undefined> | ADataProvider | null | undefined
): IChartDataContext<T> {
	const items = ref<T[]>([]) as Ref<T[]>
	const loading = ref(false)
	const error = ref<string | null>(null)

	const updateItems = () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (provider) {
			items.value = extractProviderItems<T>(provider)
		} else {
			items.value = []
		}
	}

	// Reactively watch provider instance and its internal data refs
	watch(
		() => {
			const provider: any = isRef(dataProvider) ? dataProvider.value : dataProvider
			if (!provider) return null
			const filtered = isRef(provider.filteredData) ? provider.filteredData.value : provider.filteredData
			const all = isRef(provider.allData) ? provider.allData.value : provider.allData
			const pd = isRef(provider.pageData) ? provider.pageData.value : provider.pageData
			return { provider, filtered, all, pd }
		},
		() => {
			updateItems()
		},
		{ immediate: true, deep: false }
	)

	const reload = async () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (!provider) return

		loading.value = true
		error.value = null

		try {
			if (provider.refresh) {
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

	if (getCurrentInstance()) {
		onMounted(updateItems)
	} else {
		updateItems()
	}

	return { items, loading, error, reload }
}
