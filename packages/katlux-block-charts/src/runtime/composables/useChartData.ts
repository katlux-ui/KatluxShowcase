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
 * Strips `undefined`/`null` holes from sparse arrays (e.g. on-demand batch buffers)
 * without allocating a new array when the source is already dense.
 */
function compactSparseRows<T>(rows: T[]): T[] {
	for (let i = 0; i < rows.length; i++) {
		if (rows[i] === undefined || rows[i] === null) {
			const compacted: T[] = []
			for (let j = 0; j < rows.length; j++) {
				const item = rows[j]
				if (item !== undefined && item !== null) {
					compacted.push(item)
				}
			}
			return compacted
		}
	}
	return rows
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
	const hasActiveSort = Boolean(Array.isArray(instance.sortList) && instance.sortList.length > 0)
	const hasDirtyDerivedView = Boolean((instance as any)._filterDirty || (instance as any)._sortDirty)
	const filtered = isRef(instance.filteredData) ? instance.filteredData.value : instance.filteredData

	// When streaming chunks append to allData before the debounced loadPageData() flushes,
	// _rowMap and filteredData still hold the prior chunk if no filter/sort is active.
	if (!(hasDirtyDerivedView && !hasActiveFilter && !hasActiveSort)) {
		// 1. Check sorted & mapped data (_rowMap or sortedData from client data providers)
		const rowMap = isRef((instance as any)._rowMap) ? (instance as any)._rowMap.value : (instance as any)._rowMap
		if (Array.isArray(rowMap)) {
			if (hasActiveFilter) {
				return compactSparseRows(rowMap as T[])
			}
			if (rowMap.length > 0) {
				return compactSparseRows(rowMap as T[])
			}
		}

		// 2. Check filteredData (unpaginated filtered dataset if _rowMap is absent)
		if (Array.isArray(filtered)) {
			if (hasActiveFilter) {
				// An active filter matched 0 rows -> return empty array rather than unfiltered allData
				return compactSparseRows(filtered as T[])
			}
			if (filtered.length > 0) {
				return compactSparseRows(filtered as T[])
			}
		}
	}

	// 2b. Check unpaginatedData (authoritative full-dataset cache from server fetchAll())
	const unpaginated = isRef((instance as any).unpaginatedData) ? (instance as any).unpaginatedData.value : (instance as any).unpaginatedData
	if (Array.isArray(unpaginated)) {
		return compactSparseRows(unpaginated as T[])
	}

	// 3. Check allData (unpaginated full dataset)
	const all = isRef(instance.allData) ? instance.allData.value : instance.allData
	if (Array.isArray(all) && all.length > 0) {
		// If there is an active filter and filtered was empty, do not fall back to allData
		if (hasActiveFilter && Array.isArray(filtered)) {
			return []
		}
		return compactSparseRows(all as T[])
	}

	// 3. Check accumulated _allData (accumulated dataset on server providers)
	const accumulated = isRef((instance as any)._allData) ? (instance as any)._allData.value : (instance as any)._allData
	if (Array.isArray(accumulated) && accumulated.length > 0) {
		if (hasActiveFilter && Array.isArray(filtered)) {
			return []
		}
		return compactSparseRows(accumulated as T[])
	}

	// 4. Fallback to pageData
	const raw = isRef(instance.pageData) ? instance.pageData.value : instance.pageData
	if (!raw) return []

	if (Array.isArray(raw)) {
		return compactSparseRows(raw as T[])
	}

	if (Array.isArray(raw.rows)) {
		return compactSparseRows(raw.rows as T[])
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

	let unsubscribe: (() => void) | null = null
	let lastQuerySignature = ''
	let lastSourceRef: T[] | null = null
	let lastSourceLength = -1
	let fetchSeq = 0
	let activeAbortController: AbortController | null = null
	let fetchAllPending = false
	let fetchAllError: string | null = null

	const isAbortError = (err: any): boolean => {
		return Boolean(
			err?.name === 'AbortError' ||
			err?.cause?.name === 'AbortError' ||
			(typeof err?.message === 'string' && err.message.toLowerCase().includes('abort'))
		)
	}

	const formatError = (err: any, fallback = 'Failed to fetch chart data'): string => {
		if (typeof err === 'string' && err.length > 0) return err
		if (err && typeof err.message === 'string' && err.message.length > 0) return err.message
		return fallback
	}

	const updateItems = () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (provider) {
			const nextItems = extractProviderItems<T>(provider)
			if (nextItems !== lastSourceRef || nextItems.length !== lastSourceLength) {
				lastSourceRef = nextItems
				lastSourceLength = nextItems.length
				// Snapshot into a new array reference so shallowRef always triggers when rows append
				items.value = nextItems.slice()
			}
			const rawLoading = provider.loading !== undefined
				? (isRef(provider.loading) ? provider.loading.value : ((provider as any).loading?.value ?? provider.loading))
				: false
			const rawInitial = provider.initialLoad !== undefined
				? (isRef(provider.initialLoad) ? provider.initialLoad.value : ((provider as any).initialLoad?.value ?? provider.initialLoad))
				: false
			loading.value = Boolean(fetchAllPending || rawLoading || rawInitial)

			const rawError = provider.error !== undefined
				? (isRef(provider.error) ? provider.error.value : ((provider as any).error?.value ?? provider.error))
				: null
			error.value = fetchAllError ?? (rawError ? formatError(rawError) : null)
		} else {
			lastSourceRef = null
			lastSourceLength = -1
			items.value = []
			loading.value = false
			error.value = null
		}
	}

	const cancelInFlightFetchAll = () => {
		fetchSeq++
		if (activeAbortController) {
			activeAbortController.abort()
			activeAbortController = null
		}
		fetchAllPending = false
	}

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

	const triggerFetchAll = (provider: any, fetchOptions?: { disableCache?: boolean }): Promise<void> => {
		if (!shouldFetchAll(provider)) return Promise.resolve()

		// Coordinate with provider debounce: if a filter/sort debounce is pending,
		// cancel any stale in-flight fetchAll and wait for the debounced load to fire.
		if (provider.hasPendingDebounce) {
			cancelInFlightFetchAll()
			updateItems()
			return Promise.resolve()
		}

		cancelInFlightFetchAll()
		const seq = ++fetchSeq
		const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
		activeAbortController = controller
		const expectedSignature = getQuerySignature(provider)
		lastQuerySignature = expectedSignature

		fetchAllPending = true
		fetchAllError = null
		loading.value = true
		error.value = null

		const callOptions = controller
			? { ...(fetchOptions ?? {}), signal: controller.signal }
			: fetchOptions

		let fetchPromise: Promise<any>
		try {
			fetchPromise = Promise.resolve(callOptions ? provider.fetchAll(callOptions) : provider.fetchAll())
		} catch (err) {
			fetchPromise = Promise.reject(err)
		}

		return fetchPromise
			.then(() => {
				if (seq !== fetchSeq || controller?.signal.aborted) return
				if (getQuerySignature(provider) !== expectedSignature) return
				fetchAllPending = false
				fetchAllError = null
				updateItems()
			})
			.catch((err: any) => {
				if (seq !== fetchSeq) return
				fetchAllPending = false
				if (controller?.signal.aborted || isAbortError(err)) {
					updateItems()
					return
				}
				fetchAllError = formatError(err, 'Failed to fetch chart data')
				updateItems()
			})
			.finally(() => {
				if (activeAbortController === controller) {
					activeAbortController = null
				}
			})
	}

	const setupSubscription = () => {
		cancelInFlightFetchAll()
		fetchAllError = null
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
					if (provider.hasPendingDebounce) {
						// Filter/sort is still debouncing on the provider: abort any stale
						// in-flight fetchAll and defer refetching until the debounce settles.
						cancelInFlightFetchAll()
					} else {
						triggerFetchAll(provider)
					}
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
			cancelInFlightFetchAll()
			if (unsubscribe) {
				unsubscribe()
				unsubscribe = null
			}
		})
	}

	if (getCurrentScope()) {
		onScopeDispose(() => {
			cancelInFlightFetchAll()
			if (unsubscribe) {
				unsubscribe()
				unsubscribe = null
			}
		})
	}

	const reload = async () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (!provider) return

		if (shouldFetchAll(provider)) {
			await triggerFetchAll(provider, { disableCache: true })
			return
		}

		loading.value = true
		error.value = null
		fetchAllError = null

		try {
			if (provider.refresh) {
				await provider.refresh()
			} else if (provider.loadPageData) {
				await provider.loadPageData()
			}
			updateItems()
		} catch (e: any) {
			error.value = formatError(e, 'Failed to reload chart provider')
		} finally {
			loading.value = false
		}
	}

	return { items, loading, error, reload }
}
