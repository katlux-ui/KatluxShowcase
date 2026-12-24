import { shallowRef, ref, watch, onMounted, onUnmounted, onScopeDispose, getCurrentScope, getCurrentInstance, isRef, type Ref } from 'vue'
import type { ADataProvider } from '@katlux/providers'
import { unwrapMaybeRef } from './chartUtils'
import type { IChartDataContext, IChartDataProvider, IChartProviderInternal, IUseChartDataOptions, TChartRecord } from '../../../types'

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
export function extractProviderItems<T = TChartRecord>(
	provider?: ADataProvider<T> | IChartDataProvider<T> | Ref<ADataProvider<T> | IChartDataProvider<T> | null | undefined> | null,
	options?: { fetchAll?: boolean }
): T[] {
	if (!provider) return []

	const rawInstance = isRef(provider) ? provider.value : provider
	if (!rawInstance) return []
	const instance = rawInstance as IChartProviderInternal<T>
	const skipUnpaginated = options?.fetchAll === false && typeof instance.fetchAll === 'function'

	const hasActiveFilter = Boolean(
		instance.filter && (
			(typeof instance.filter === 'object' && Object.keys(instance.filter).length > 0) ||
			(typeof instance.hasFilter === 'boolean' && instance.hasFilter) ||
			(typeof instance.hasFilter === 'function' && instance.hasFilter())
		)
	)
	const hasActiveSort = Boolean(Array.isArray(instance.sortList) && instance.sortList.length > 0)
	const hasDirtyDerivedView = Boolean(instance._filterDirty || instance._sortDirty)
	const filtered = isRef(instance.filteredData) ? instance.filteredData.value : instance.filteredData

	// When streaming chunks append to allData before the debounced loadPageData() flushes,
	// _rowMap and filteredData still hold the prior chunk if no filter/sort is active.
	if (!(hasDirtyDerivedView && !hasActiveFilter && !hasActiveSort)) {
		// 1. Check sorted & mapped data (_rowMap or sortedData from client data providers)
		const rowMap = isRef(instance._rowMap) ? instance._rowMap.value : instance._rowMap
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
	const unpaginated = isRef(instance.unpaginatedData) ? instance.unpaginatedData.value : instance.unpaginatedData
	if (!skipUnpaginated && Array.isArray(unpaginated)) {
		return compactSparseRows(unpaginated as T[])
	}

	// 3. Check allData (unpaginated full dataset)
	const all = isRef(instance.allData) ? instance.allData.value : instance.allData
	if (Array.isArray(all) && all.length > 0 && !(skipUnpaginated && Array.isArray(unpaginated) && all === unpaginated)) {
		// If there is an active filter and filtered was empty, do not fall back to allData
		if (hasActiveFilter && Array.isArray(filtered)) {
			return []
		}
		return compactSparseRows(all as T[])
	}

	// 3. Check accumulated _allData (accumulated dataset on server providers)
	const accumulated = isRef(instance._allData) ? instance._allData.value : instance._allData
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

	if ('rows' in raw && Array.isArray(raw.rows)) {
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
export function useChartData<T = TChartRecord>(
	dataProvider: Ref<ADataProvider<T> | IChartDataProvider<T> | null | undefined> | ADataProvider<T> | IChartDataProvider<T> | null | undefined,
	options?: IUseChartDataOptions
): IChartDataContext<T> {
	type TProviderValue = ADataProvider<T> | IChartDataProvider<T> | null | undefined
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
	let lastUnpaginatedPresent = false

	const hasUnpaginatedData = (provider: TProviderValue): boolean => {
		if (!provider) return false
		return Array.isArray(unwrapMaybeRef((provider as IChartProviderInternal<T>).unpaginatedData))
	}

	const isAbortError = (err: unknown): boolean => {
		if (typeof err !== 'object' || err === null) return false
		const e = err as { name?: unknown; cause?: { name?: unknown }; message?: unknown }
		return Boolean(
			e.name === 'AbortError' ||
			e.cause?.name === 'AbortError' ||
			(typeof e.message === 'string' && e.message.toLowerCase().includes('abort'))
		)
	}

	const formatError = (err: unknown, fallback = 'Failed to fetch chart data'): string => {
		if (typeof err === 'string' && err.length > 0) return err
		if (typeof err === 'object' && err !== null) {
			const msg = (err as { message?: unknown }).message
			if (typeof msg === 'string' && msg.length > 0) return msg
		}
		return fallback
	}

	const updateItems = () => {
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		if (provider) {
			const fetchAllEnabled = resolveFetchAll()
			const nextItems = extractProviderItems<T>(provider, { fetchAll: fetchAllEnabled })
			if (nextItems !== lastSourceRef || nextItems.length !== lastSourceLength) {
				lastSourceRef = nextItems
				lastSourceLength = nextItems.length
				// Snapshot into a new array reference so shallowRef always triggers when rows append
				items.value = nextItems.slice()
			}
			if (fetchAllEnabled && hasUnpaginatedData(provider)) {
				lastUnpaginatedPresent = true
			}
			const rawLoading = unwrapMaybeRef(provider.loading) ?? false
			const rawInitial = unwrapMaybeRef(provider.initialLoad) ?? false
			loading.value = Boolean(fetchAllPending || rawLoading || rawInitial)

			const rawError = unwrapMaybeRef(provider.error) ?? null
			error.value = fetchAllError ?? (rawError ? formatError(rawError) : null)
		} else {
			lastSourceRef = null
			lastSourceLength = -1
			lastUnpaginatedPresent = false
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

	const getQuerySignature = (provider: TProviderValue): string => {
		const filter = unwrapMaybeRef(provider?.filter)
		const sortList = unwrapMaybeRef(provider?.sortList)
		try {
			return JSON.stringify({ filter: filter ?? null, sortList: sortList ?? null })
		} catch {
			return ''
		}
	}

	const resolveFetchAll = (): boolean => {
		const raw = options?.fetchAll
		if (typeof raw === 'function') return raw() !== false
		if (isRef(raw)) return raw.value !== false
		return raw !== false
	}

	const shouldFetchAll = (provider: TProviderValue): boolean => {
		return resolveFetchAll() && Boolean(provider && typeof provider.fetchAll === 'function')
	}

	const triggerFetchAll = (provider: TProviderValue, fetchOptions?: { disableCache?: boolean }): Promise<void> => {
		if (!provider || !shouldFetchAll(provider)) return Promise.resolve()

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
		lastUnpaginatedPresent = false

		fetchAllPending = true
		fetchAllError = null
		loading.value = true
		error.value = null

		const callOptions = controller
			? { ...(fetchOptions ?? {}), signal: controller.signal }
			: fetchOptions

		let fetchPromise: Promise<unknown>
		try {
			fetchPromise = Promise.resolve(callOptions ? provider.fetchAll!(callOptions) : provider.fetchAll!())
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
			.catch((err: unknown) => {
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
		lastUnpaginatedPresent = false
		if (unsubscribe) {
			unsubscribe()
			unsubscribe = null
		}
		const isServer = typeof window === 'undefined' || (typeof import.meta !== 'undefined' && Boolean((import.meta as ImportMeta & { server?: boolean }).server))
		const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
		lastQuerySignature = getQuerySignature(provider)

		if (!isServer && provider?.subscribe) {
			// subscribe() is called by provider.notify() on every state mutation
			// (pageData, loading, rowCount, etc.) — no need to watch __v_skip properties.
			// Skip on SSR to prevent leaking subscriptions across server requests.
			unsubscribe = provider.subscribe(() => {
				const currentSignature = getQuerySignature(provider)
				const unpaginatedInvalidated = shouldFetchAll(provider) && lastUnpaginatedPresent && !hasUnpaginatedData(provider)
				if (shouldFetchAll(provider) && (currentSignature !== lastQuerySignature || unpaginatedInvalidated)) {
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

	if (isRef(options?.fetchAll) || typeof options?.fetchAll === 'function') {
		watch(resolveFetchAll, (enabled, prevEnabled) => {
			if (enabled === prevEnabled) return
			const provider = isRef(dataProvider) ? dataProvider.value : dataProvider
			if (!enabled) {
				cancelInFlightFetchAll()
				fetchAllError = null
				updateItems()
			} else if (provider) {
				lastQuerySignature = getQuerySignature(provider)
				triggerFetchAll(provider)
				updateItems()
			}
		})
	}

	if (options?.onError) {
		watch(error, (err, prev) => {
			if (err !== prev && (err !== null || prev !== undefined)) {
				options.onError!(err)
			}
		}, { immediate: true })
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
		} catch (e: unknown) {
			error.value = formatError(e, 'Failed to reload chart provider')
		} finally {
			loading.value = false
		}
	}

	return { items, loading, error, reload }
}
