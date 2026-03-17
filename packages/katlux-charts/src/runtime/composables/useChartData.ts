import { ref, watch, onMounted, isRef, type Ref } from 'vue'

export interface IChartDataContext<T = any> {
	items: Ref<T[]>
	loading: Ref<boolean>
	error: Ref<string | null>
	reload: () => Promise<void>
}

/**
 * Robust data fetcher for charts. Supports:
 * 1. Plain arrays
 * 2. Katlux DataProviders (with .pageData ref)
 * 3. Legacy fetchable providers (with .fetch() method)
 */
export function useChartData<T = any>(
	providerOrData: Ref<any>
): IChartDataContext<T> {
	const items = ref<T[]>([]) as Ref<T[]>
	const loading = ref(false)
	const error = ref<string | null>(null)

	const load = async () => {
		const source = providerOrData.value
		if (!source) {
			items.value = []
			return
		}

		loading.value = true
		error.value = null

		try {
			// 1. Plain array
			if (Array.isArray(source)) {
				items.value = source as T[]
				return
			}

			// 2. Katlux DataProvider (has pageData ref)
			if (source.pageData) {
				items.value = (isRef(source.pageData) ? source.pageData.value : source.pageData) as T[]
				return
			}

			// 3. Legacy fetchable provider
			if (typeof source.fetch === 'function') {
				const result = await source.fetch()
				items.value = (result?.rows ?? result ?? []) as T[]
				return
			}

			// 4. Object with rows
			if (source.rows) {
				items.value = source.rows as T[]
				return
			}
		} catch (e: any) {
			error.value = e?.message ?? 'Failed to load chart data'
		} finally {
			loading.value = false
		}
	}

	const reload = load

	onMounted(load)

	// Watch the provider instance itself
	watch(providerOrData, load)

	// High priority: watch the pageData of the current provider (if it exists)
	// This ensures that when a provider finishes an async load, the chart re-renders.
	watch(() => providerOrData.value?.pageData?.value, (newRows) => {
		if (newRows) items.value = newRows as T[]
	}, { deep: true })

	return { items, loading, error, reload }
}
