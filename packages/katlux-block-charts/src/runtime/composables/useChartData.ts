import { ref, watch, onMounted, isRef, type Ref } from 'vue'
import type { ADataProvider } from '@katlux/providers'

export interface IChartDataContext<T = any> {
	items: Ref<T[]>
	loading: Ref<boolean>
	error: Ref<string | null>
	reload: () => Promise<void>
}

/**
 * Extracts item rows from a Katlux DataProvider instance.
 * Consumes data strictly through the standard `pageData` ref of `ADataProvider`.
 */
export function extractProviderItems<T = any>(
	provider?: ADataProvider | any
): T[] {
	if (!provider) return []

	const instance = isRef(provider) ? provider.value : provider
	if (!instance) return []

	let raw = instance.pageData
	if (isRef(raw)) {
		raw = raw.value
	}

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
 * Consumes data exclusively through Katlux DataProvider instances (Server-side or Client-side),
 * automatically enforcing unpaginated mode (`pageSize = -1`) so all rows are loaded into `pageData`.
 */
export function useChartData<T = any>(
	dataProvider: Ref<ADataProvider | null | undefined> | ADataProvider | null | undefined
): IChartDataContext<T> {
	const items = ref<T[]>([]) as Ref<T[]>
	const loading = ref(false)
	const error = ref<string | null>(null)

	const ensureUnpaginated = (provider: any) => {
		if (provider && provider.pageSize && provider.pageSize.value > 0) {
			provider.pageSize.value = -1
		}
	}

	const updateItems = () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		ensureUnpaginated(provider)
		items.value = extractProviderItems<T>(provider)
	}

	// Reactively watch provider instance and its internal pageData ref
	watch(
		() => {
			const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
			if (!provider) return null

			ensureUnpaginated(provider)

			const pd = isRef(provider.pageData) ? provider.pageData.value : provider.pageData
			return { provider, pd }
		},
		() => {
			updateItems()
		},
		{ immediate: true, deep: true }
	)

	const reload = async () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (!provider) return

		loading.value = true
		error.value = null

		try {
			ensureUnpaginated(provider)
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

	onMounted(updateItems)

	return { items, loading, error, reload }
}
