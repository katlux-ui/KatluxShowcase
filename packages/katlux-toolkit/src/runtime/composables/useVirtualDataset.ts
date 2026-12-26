import {
	ref,
	shallowRef,
	computed,
	unref,
	isRef,
	toValue,
	watch,
	onScopeDispose,
	getCurrentScope,
	type Ref
} from 'vue'
import type { IDataFilter, TDataRow } from '@katlux/providers'
import { useVirtualScroll, type IUseVirtualScrollReturn } from './useVirtualScroll'
import { useDataProvider, type IUseDataProviderReturn } from './useDataProvider'
import type {
	IDataProviderLike,
	IUseVirtualDatasetOptions,
	IUseVirtualDatasetReturn,
	IVirtualProviderSnapshot,
	IVirtualTreeRow
} from '@katlux/toolkit/types'
import {
	buildSelectionIdSet,
	buildTreeSelectionGraph,
	computeNextTreeToggleState,
	computePageScopedSelectAllRows,
	createTreeNodeSkeleton,
	createTreeSelectionEvaluator,
	detectEncryptedCellValue,
	extractVirtualRowId,
	getTreeAncestorIds,
	getTreeBranchRows,
	hasDirectUnloadedChildren,
	isTreeDataProvider,
	resolveSelectionRowId
} from './virtualDataset/treeSelectionHelpers'
import {
	classifyVirtualStateChange,
	isUseDataProviderReturn,
	resolveInMemoryDatasetRows,
	resolveProviderAllDataRef,
	resolveVirtualEncryptionCachePolicy,
	resolveVirtualItemsArray,
	resolveVirtualTotalCount,
	unwrapRefLike
} from './virtualDataset/cacheStateHelpers'
import {
	computeNextKeyboardFocusIndex,
	resolveDomItemHeight,
	resolveDomTheadOffset,
	resolveDomViewportHeight
} from './virtualDataset/keyboardNavHelpers'

export type { IUseVirtualDatasetOptions, IUseVirtualDatasetReturn } from '@katlux/toolkit/types'
export { getTreeBranchRows, getTreeAncestorIds } from './virtualDataset/treeSelectionHelpers'
export {
	formatVirtualErrorMessage,
	deriveVirtualCurrentPage,
	resolveVirtualSeekTarget
} from './virtualDataset/cacheStateHelpers'

/**
 * Centralized composable bridge connecting Katlux DataProviders with virtual scrolling,
 * delivered-row caching, decryption retention, page queue scheduling, keyboard navigation,
 * and flat/tree selection state.
 */
export function useVirtualDataset<T = TDataRow>(
	options: IUseVirtualDatasetOptions<T>
): IUseVirtualDatasetReturn<T> {
	const resolveRawProvider = (): IDataProviderLike | null | undefined => {
		if (isUseDataProviderReturn<T>(options.dataProvider)) {
			return options.dataProvider.rawProvider
		}
		return toValue(options.dataProvider) as IDataProviderLike | null | undefined
	}

	const rawProvider = resolveRawProvider()
	const initialPageSize = unwrapRefLike(rawProvider?.pageSize)
	const datasetPageSize = ref<number>(toValue(options.pageSize) ?? (typeof initialPageSize === 'number' ? initialPageSize : 10))

	if (options.pageSize !== undefined && (isRef(options.pageSize) || typeof options.pageSize === 'function')) {
		watch(() => toValue(options.pageSize), (newVal) => {
			if (newVal !== undefined && newVal !== datasetPageSize.value) {
				datasetPageSize.value = newVal
			}
		})
	}

	const dpBridge: IUseDataProviderReturn<T> = isUseDataProviderReturn<T>(options.dataProvider)
		? options.dataProvider
		: useDataProvider<T>(() => resolveRawProvider(), { pageSize: datasetPageSize })

	let customChangeCount = 0
	let customUnsub: (() => void) | null = null
	const attachCustomProviderListener = (dp: IDataProviderLike | null | undefined) => {
		if (customUnsub) {
			try { customUnsub() } catch { /* ignore unsubscribe errors on provider swap */ }
			customUnsub = null
		}
		if (dp && typeof dp.on === 'function') {
			try {
				const off = dp.on('change', () => {
					customChangeCount++
					dpBridge.stateVersion.value++
				})
				customUnsub = () => {
					if (typeof off === 'function') off()
					else if (typeof dp.off === 'function') dp.off('change')
				}
			} catch { /* ignore providers that do not support 'change' event */ }
		}
	}

	attachCustomProviderListener(resolveRawProvider())
	if (getCurrentScope()) {
		onScopeDispose(() => {
			if (customUnsub) {
				try { customUnsub() } catch { /* ignore unsubscribe errors on scope dispose */ }
				customUnsub = null
			}
		})
	}

	if (isRef(options.dataProvider) || typeof options.dataProvider === 'function') {
		watch(resolveRawProvider, (newDp) => attachCustomProviderListener(newDp))
	}

	const pageRows = computed<T[]>(() => dpBridge.pageData.value || [])
	const activeFilter = computed<IDataFilter | null>(() => dpBridge.filter.value || unwrapRefLike(dpBridge.rawProvider?.filter) || null)
	const effectivePageSize = computed<number>(() => {
		const ps = toValue(options.pageSize) ?? dpBridge.pageSize.value ?? unwrapRefLike(dpBridge.rawProvider?.pageSize)
		return typeof ps === 'number' && ps > 0 ? ps : 10
	})
	const isLoading = computed<boolean>(() => dpBridge.loading.value || dpBridge.initialLoad.value || false)

	const dpFields = computed<string[]>(() => {
		const _ver = dpBridge.stateVersion.value
		const bridgeFields = dpBridge.fields?.value
		if (Array.isArray(bridgeFields) && bridgeFields.length > 0) return bridgeFields
		const rawFields = dpBridge.rawProvider?.fields
		if (Array.isArray(rawFields) && rawFields.length > 0) return [...rawFields]
		if (pageRows.value.length > 0 && pageRows.value[0] && typeof pageRows.value[0] === 'object') {
			return Object.keys(pageRows.value[0] as object).filter(k => !k.startsWith('__'))
		}
		return []
	})

	const rowIdKey = computed<string>(() => toValue(options.idKey) || dpBridge.rawProvider?.idKey || 'id')

	// Avoid invoking dynamic height callbacks `(item, index) => number` as 0-arg Vue getters via toValue()
	const resolveItemHeightOption = (): number | ((item: T, index: number) => number) | undefined => {
		const raw = unref(options.itemHeight)
		if (typeof raw === 'function' && raw.length === 0) {
			return (raw as () => number | ((item: T, index: number) => number) | undefined)()
		}
		return raw as number | ((item: T, index: number) => number) | undefined
	}

	const datasetItems = computed<T[]>(() => {
		const _ver = dpBridge.stateVersion.value
		return resolveVirtualItemsArray(dpBridge.rawProvider, pageRows.value, Boolean(toValue(options.virtualScroll)))
	})

	const deliveredRowsCache = shallowRef<Map<unknown, T>>(new Map())
	const deliveredIndexCache = shallowRef<Map<number, T>>(new Map())

	const inMemoryDatasetRows = computed<T[] | undefined>(() => {
		const _ver = dpBridge.stateVersion.value
		return resolveInMemoryDatasetRows(
			dpBridge.rawProvider,
			pageRows.value,
			deliveredRowsCache.value,
			dpBridge.rowCount.value,
			rowIdKey.value
		)
	})

	const virtualTotalCount = computed<number>(() => {
		const _ver = dpBridge.stateVersion.value
		return resolveVirtualTotalCount(
			dpBridge.rawProvider,
			dpBridge.rowCount.value,
			datasetItems.value,
			pageRows.value.length,
			Boolean(toValue(options.virtualScroll))
		)
	})

	const virtualScrollReturn: IUseVirtualScrollReturn<T> = useVirtualScroll<T>({
		totalCount: virtualTotalCount,
		items: datasetItems,
		getItem: (index: number) => deliveredIndexCache.value.get(index) as T,
		itemHeight: computed(() => resolveItemHeightOption() ?? 40),
		containerHeight: computed(() => toValue(options.viewportHeight) ?? toValue(options.containerHeight) ?? 500),
		buffer: computed(() => toValue(options.buffer) ?? 5),
		virtualScroll: computed(() => !!toValue(options.virtualScroll)),
		columns: options.columns,
		scrollThreshold: options.scrollThreshold,
		onThresholdReach: () => {
			const dp = dpBridge.rawProvider
			if (
				!toValue(options.virtualScroll) &&
				typeof dp?.nextPage === 'function' &&
				dpBridge.rowCount.value > 0 &&
				effectivePageSize.value > 0 &&
				(dpBridge.currentPage.value * effectivePageSize.value) < dpBridge.rowCount.value
			) {
				dp.nextPage()
			}
			options.onThresholdReach?.()
		}
	})

	const {
		visibleItems, startIndex, endIndex, topSpacerHeight, bottomSpacerHeight,
		totalHeight, scrollTop, viewportHeight, containerRef, onScroll, scrollToIndex, containerCssVars
	} = virtualScrollReturn

	const deliveredRowVersions = new Map<unknown, number>()
	const loadedPages = new Set<number>()
	const pendingPages = new Set<number>()
	const failedPages = shallowRef<Map<number, unknown>>(new Map())
	const windowError = ref<unknown>(null)
	const error = computed<unknown>({
		get: () => windowError.value ?? dpBridge.error.value,
		set: (val: unknown) => { windowError.value = val }
	})
	let inFlightPage: number | null = null
	let activeFetchController: AbortController | null = null
	let isFetchingPage = false
	let pendingPageSwitch = false
	let cacheGeneration = 0
	let dataVersion = 0

	const buildSnapshot = (dp: IDataProviderLike | null | undefined): IVirtualProviderSnapshot => ({
		provider: dp,
		stateVersion: dpBridge.stateVersion.value,
		pageRowsRef: pageRows.value,
		allDataRef: resolveProviderAllDataRef(dp),
		loading: Boolean(dpBridge.loading.value),
		initialLoad: Boolean(dpBridge.initialLoad.value),
		error: dpBridge.error.value,
		rowCount: dpBridge.rowCount.value,
		currentPage: dpBridge.currentPage.value,
		batchGeneration: (dp as (IDataProviderLike & { _batchGeneration?: unknown }) | null | undefined)?._batchGeneration,
		loadedBatchesSize: dp?.loadedBatches instanceof Set ? dp.loadedBatches.size : 0,
		batchProgress: dp?.batchProgress,
		isBatchLoading: Boolean(dp?.isBatchLoading),
		customChangeCount
	})

	let snapshot = buildSnapshot(dpBridge.rawProvider)

	const getVisiblePageRange = (): { startPage: number; endPage: number } | null => {
		const ps = effectivePageSize.value
		if (!ps || ps <= 0) return null
		const start = startIndex.value
		const end = endIndex.value
		const startPage = Math.floor(start / ps) + 1
		const endPage = Math.floor(Math.max(0, end - 1) / ps) + 1
		return { startPage, endPage }
	}

	const getVisibleIndexBounds = (range: { startPage: number; endPage: number } | null): { minIdx: number; maxIdx: number } => {
		const ps = effectivePageSize.value
		if (range && ps > 0) {
			return {
				minIdx: (range.startPage - 1) * ps,
				maxIdx: range.endPage * ps
			}
		}
		return {
			minIdx: startIndex.value,
			maxIdx: endIndex.value
		}
	}

	const pruneOffscreenEncryptedCache = (range: { startPage: number; endPage: number } | null) => {
		if (!toValue(options.virtualScroll)) return
		const policy = resolveVirtualEncryptionCachePolicy(dpBridge.rawProvider)
		if (!policy.evictOffscreen) return

		const { minIdx, maxIdx } = getVisibleIndexBounds(range)
		if (range) {
			for (const page of Array.from(loadedPages)) {
				if (page < range.startPage || page > range.endPage) {
					loadedPages.delete(page)
				}
			}
		}

		const idKey = rowIdKey.value
		const retainedIds = new Set<unknown>()
		let indexChanged = false
		const nextIndexCache = new Map<number, T>()
		for (const [idx, row] of deliveredIndexCache.value.entries()) {
			if (idx >= minIdx && idx < maxIdx) {
				nextIndexCache.set(idx, row)
				const id = extractVirtualRowId(row, idKey)
				if (id !== undefined && id !== null) retainedIds.add(id)
			} else {
				indexChanged = true
			}
		}

		let rowsChanged = false
		const nextRowsCache = new Map<unknown, T>()
		for (const [id, row] of deliveredRowsCache.value.entries()) {
			if (retainedIds.has(id)) {
				nextRowsCache.set(id, row)
			} else {
				deliveredRowVersions.delete(id)
				rowsChanged = true
			}
		}

		if (indexChanged) deliveredIndexCache.value = nextIndexCache
		if (rowsChanged) deliveredRowsCache.value = nextRowsCache
	}

	const touchVisibleCachedRows = () => {
		if (!toValue(options.virtualScroll)) return
		const idxMap = deliveredIndexCache.value
		const rowMap = deliveredRowsCache.value
		if (idxMap.size === 0 && rowMap.size === 0) return
		const idKey = rowIdKey.value
		const start = startIndex.value
		const end = endIndex.value
		for (let idx = start; idx < end; idx++) {
			if (idxMap.has(idx)) {
				const row = idxMap.get(idx)!
				idxMap.delete(idx)
				idxMap.set(idx, row)
				const id = extractVirtualRowId(row, idKey)
				if (id !== undefined && id !== null && rowMap.has(id)) {
					const cachedRow = rowMap.get(id)!
					rowMap.delete(id)
					rowMap.set(id, cachedRow)
				}
			}
		}
	}

	const writeRowsToCache = (rows: T[], startIdx: number, reset: boolean) => {
		const policy = resolveVirtualEncryptionCachePolicy(dpBridge.rawProvider)
		const isVirtual = Boolean(toValue(options.virtualScroll))
		if (reset) deliveredRowVersions.clear()
		const nextCache = reset ? new Map<unknown, T>() : new Map(deliveredRowsCache.value)
		const nextIndexCache = reset ? new Map<number, T>() : new Map(deliveredIndexCache.value)
		const idKey = rowIdKey.value

		const protectedIds = new Set<unknown>()
		const protectedIndices = new Set<number>()

		if (Array.isArray(rows) && rows.length > 0) {
			for (let i = 0; i < rows.length; i++) {
				const r = rows[i]
				const idx = startIdx + i
				protectedIndices.add(idx)
				nextIndexCache.delete(idx)
				nextIndexCache.set(idx, r)
				const id = extractVirtualRowId(r, idKey)
				if (id !== undefined && id !== null) {
					protectedIds.add(id)
					nextCache.delete(id)
					nextCache.set(id, r)
					deliveredRowVersions.set(id, dataVersion)
				}
			}
		}

		if (policy.evictOffscreen && isVirtual) {
			const range = getVisiblePageRange()
			const { minIdx, maxIdx } = getVisibleIndexBounds(range)
			if (range) {
				for (const page of Array.from(loadedPages)) {
					if (page < range.startPage || page > range.endPage) {
						loadedPages.delete(page)
					}
				}
			}
			const retainedIds = new Set<unknown>()
			for (const [idx, row] of Array.from(nextIndexCache.entries())) {
				if (idx < minIdx || idx >= maxIdx) {
					nextIndexCache.delete(idx)
				} else {
					const id = extractVirtualRowId(row, idKey)
					if (id !== undefined && id !== null) retainedIds.add(id)
				}
			}
			for (const id of Array.from(nextCache.keys())) {
				if (!retainedIds.has(id)) {
					nextCache.delete(id)
					deliveredRowVersions.delete(id)
				}
			}
		} else if (policy.maxCacheSize !== null) {
			const limit = policy.maxCacheSize
			if (isVirtual) {
				const start = startIndex.value
				const end = endIndex.value
				for (let idx = start; idx < end; idx++) {
					protectedIndices.add(idx)
					const visibleRow = nextIndexCache.get(idx)
					if (visibleRow !== undefined) {
						const id = extractVirtualRowId(visibleRow, idKey)
						if (id !== undefined && id !== null) protectedIds.add(id)
					}
				}
			} else if (Array.isArray(pageRows.value)) {
				for (let i = 0; i < pageRows.value.length; i++) {
					const id = extractVirtualRowId(pageRows.value[i], idKey)
					if (id !== undefined && id !== null) protectedIds.add(id)
				}
			}

			const evictedIds = new Set<unknown>()
			if (nextCache.size > limit) {
				for (const key of Array.from(nextCache.keys())) {
					if (nextCache.size <= limit) break
					if (protectedIds.has(key)) continue
					nextCache.delete(key)
					deliveredRowVersions.delete(key)
					evictedIds.add(key)
				}
			}

			const ps = effectivePageSize.value
			if (evictedIds.size > 0) {
				for (const [idx, row] of Array.from(nextIndexCache.entries())) {
					if (protectedIndices.has(idx)) continue
					const id = extractVirtualRowId(row, idKey)
					if (id !== undefined && id !== null && evictedIds.has(id)) {
						nextIndexCache.delete(idx)
						if (ps > 0) loadedPages.delete(Math.floor(idx / ps) + 1)
					}
				}
			}

			if (nextIndexCache.size > limit) {
				for (const idx of Array.from(nextIndexCache.keys())) {
					if (nextIndexCache.size <= limit) break
					if (protectedIndices.has(idx)) continue
					nextIndexCache.delete(idx)
					if (ps > 0) loadedPages.delete(Math.floor(idx / ps) + 1)
				}
			}
		}

		deliveredRowsCache.value = nextCache
		deliveredIndexCache.value = nextIndexCache
	}

	const getStateClassification = (dp: IDataProviderLike | null | undefined) => classifyVirtualStateChange({
		dp,
		dpBridgeStateVersion: dpBridge.stateVersion.value,
		pageRowsRef: pageRows.value,
		loading: Boolean(dpBridge.loading.value),
		initialLoad: Boolean(dpBridge.initialLoad.value),
		error: dpBridge.error.value,
		currentPage: dpBridge.currentPage.value,
		customChangeCount,
		isFetchingPage,
		snapshot
	})

	if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
		const dp = dpBridge.rawProvider
		const curPage = dpBridge.currentPage.value || unwrapRefLike(dp?.currentPage) || 1
		const ps = effectivePageSize.value
		writeRowsToCache(pageRows.value, curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0, true)
		loadedPages.add(curPage)
	}
	snapshot = buildSnapshot(dpBridge.rawProvider)

	const isPageInVisibleRange = (page: number, range: { startPage: number; endPage: number } | null): boolean => {
		if (!range) return true
		return page >= range.startPage && page <= range.endPage
	}

	const pruneStaleQueuedPages = (range: { startPage: number; endPage: number } | null) => {
		if (!range || pendingPages.size === 0) return
		for (const page of pendingPages) {
			if (page < range.startPage || page > range.endPage) {
				pendingPages.delete(page)
			}
		}
	}

	const abortActiveFetch = () => {
		if (!activeFetchController && !isFetchingPage && inFlightPage === null) return
		const controller = activeFetchController
		activeFetchController = null
		inFlightPage = null
		isFetchingPage = false
		controller?.abort()
	}

	const processPageQueue = async () => {
		if (isFetchingPage || pendingPages.size === 0) return

		// Drop any queued pages that have scrolled out of the current visible window before dequeuing
		pruneStaleQueuedPages(getVisiblePageRange())
		if (pendingPages.size === 0) return

		const nextPage = pendingPages.values().next().value as number
		pendingPages.delete(nextPage)
		if (loadedPages.has(nextPage)) {
			if (pendingPages.size > 0) processPageQueue()
			return
		}

		const dp = dpBridge.rawProvider
		if (!dp) return

		const currentGen = cacheGeneration
		const versionBefore = dpBridge.stateVersion.value
		const pageBefore = pageRows.value
		const allBefore = resolveProviderAllDataRef(dp)
		const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
		activeFetchController = controller
		inFlightPage = nextPage
		isFetchingPage = true
		let resolved = false
		try {
			const ps = effectivePageSize.value
			const pageStart = (nextPage - 1) * ps
			const pageEnd = pageStart + ps
			const fetchOptions = controller ? { signal: controller.signal } : undefined
			let resolvedRows: T[] | undefined
			if (typeof dp.resolveRangeRows === 'function') {
				resolvedRows = await dp.resolveRangeRows(pageStart, pageEnd, fetchOptions) as T[]
			} else if (typeof dp.getWindowRows === 'function') {
				resolvedRows = await dp.getWindowRows(pageStart, pageEnd, fetchOptions) as T[]
			} else if (typeof dp.loadRange === 'function') {
				await dp.loadRange(pageStart, pageEnd, fetchOptions)
				const rowMap = unwrapRefLike(dp.rowMap)
				if (Array.isArray(rowMap)) resolvedRows = rowMap.slice(pageStart, pageEnd) as T[]
			}

			if (currentGen !== cacheGeneration || controller?.signal.aborted) return

			if (
				dpBridge.stateVersion.value !== versionBefore &&
				pageRows.value === pageBefore &&
				resolveProviderAllDataRef(dp) === allBefore &&
				dpBridge.currentPage.value === snapshot.currentPage
			) {
				// Providers like CTreeClientDataProvider decrypt nodes and call notify() inside resolveRangeRows without replacing pageData/allData
				snapshot.stateVersion = dpBridge.stateVersion.value
				snapshot.rowCount = dpBridge.rowCount.value
			}

			if (Array.isArray(resolvedRows) && resolvedRows.length > 0) {
				writeRowsToCache(resolvedRows, pageStart, false)
				resolved = true
			}
		} catch (err: unknown) {
			const errName = err && typeof err === 'object' && 'name' in err ? (err as { name?: unknown }).name : undefined
			if (!controller?.signal.aborted && errName !== 'AbortError' && currentGen === cacheGeneration) {
				console.warn('[useVirtualDataset] processPageQueue error:', err)
				windowError.value = err
				const nextFailed = new Map(failedPages.value)
				nextFailed.set(nextPage, err)
				failedPages.value = nextFailed
			}
		} finally {
			if (resolved && currentGen === cacheGeneration && !controller?.signal.aborted) {
				loadedPages.add(nextPage)
				if (failedPages.value.has(nextPage)) {
					const nextFailed = new Map(failedPages.value)
					nextFailed.delete(nextPage)
					failedPages.value = nextFailed
					windowError.value = nextFailed.size === 0 ? null : nextFailed.values().next().value
				} else if (failedPages.value.size === 0) {
					windowError.value = null
				}
			}
			if (activeFetchController === controller) {
				activeFetchController = null
				inFlightPage = null
				isFetchingPage = false
			}
			if (!isFetchingPage && pendingPages.size > 0) processPageQueue()
		}
	}

	const queuePage = (page: number) => {
		if (loadedPages.has(page) || inFlightPage === page || failedPages.value.has(page)) return
		// Deduplicate and move to the latest position in the queue
		if (pendingPages.has(page)) pendingPages.delete(page)
		pendingPages.add(page)
	}

	const ensureVisiblePagesLoaded = () => {
		if (typeof window === 'undefined' || !toValue(options.virtualScroll)) return
		const dp = dpBridge.rawProvider
		if (!dp) return

		const range = getVisiblePageRange()
		const policy = resolveVirtualEncryptionCachePolicy(dp)
		if (policy.evictOffscreen) {
			pruneOffscreenEncryptedCache(range)
		} else if (policy.maxCacheSize !== null) {
			touchVisibleCachedRows()
		}
		if (!range) return

		// Drop stale out-of-view pages so the currently visible window loads immediately
		pruneStaleQueuedPages(range)

		// Clear failed-page entries that scrolled out of view so scrolling back retries them
		if (failedPages.value.size > 0) {
			let changed = false
			const nextFailed = new Map(failedPages.value)
			for (const page of nextFailed.keys()) {
				if (!isPageInVisibleRange(page, range)) {
					nextFailed.delete(page)
					changed = true
				}
			}
			if (changed) {
				failedPages.value = nextFailed
				windowError.value = nextFailed.size === 0 ? null : nextFailed.values().next().value
			}
		}

		for (let p = range.startPage; p <= range.endPage; p++) queuePage(p)

		// Cancel stale out-of-view in-flight fetch and release the slot immediately so the visible window does not wait
		if (isFetchingPage && inFlightPage !== null && !isPageInVisibleRange(inFlightPage, range)) {
			abortActiveFetch()
		}

		if (pendingPages.size > 0) processPageQueue()
	}

	const retry = async (): Promise<void> => {
		if (failedPages.value.size > 0) {
			failedPages.value = new Map()
		}
		windowError.value = null
		if (toValue(options.virtualScroll)) {
			if (dpBridge.error.value && typeof dpBridge.loadPageData === 'function') {
				await dpBridge.loadPageData()
			}
			ensureVisiblePagesLoaded()
			return
		}
		if (typeof dpBridge.loadPageData === 'function') {
			await dpBridge.loadPageData()
		}
	}

	if (getCurrentScope()) {
		onScopeDispose(() => {
			pendingPages.clear()
			abortActiveFetch()
			if (resolveVirtualEncryptionCachePolicy(dpBridge.rawProvider).isEncrypted) {
				deliveredRowsCache.value = new Map()
				deliveredIndexCache.value = new Map()
				deliveredRowVersions.clear()
				loadedPages.clear()
			}
		})
	}

	watch([startIndex, endIndex, () => datasetItems.value.length, dpBridge.stateVersion, () => !!toValue(options.virtualScroll)], () => {
		if (typeof window !== 'undefined') ensureVisiblePagesLoaded()
	}, { immediate: true })

	const knownTreeNodesById = new Map<unknown, T>()
	const seenTreeNodeIds = new Set<unknown>()
	const pendingSelectedParents = new Set<unknown>()
	const pendingUnselectedParents = new Set<unknown>()
	const verifiedCompleteParents = new Set<unknown>()
	const getExpandedSignature = (dp: IDataProviderLike | null | undefined): string => {
		const raw = dp?.expandedNodes
		const exp = raw && typeof raw === 'object' && 'value' in raw ? raw.value : raw
		if (!exp) return ''
		const arr = Array.isArray(exp) ? exp : (exp instanceof Set ? Array.from(exp) : [])
		return JSON.stringify(arr.slice().sort())
	}
	let lastExpandedSig = getExpandedSignature(dpBridge.rawProvider)
	let isPropagatingTreeSelection = false

	const resetTreeNodeCache = (clearPending: boolean = false) => {
		knownTreeNodesById.clear()
		seenTreeNodeIds.clear()
		verifiedCompleteParents.clear()
		if (clearPending) {
			pendingSelectedParents.clear()
			pendingUnselectedParents.clear()
		}
	}

	if (getCurrentScope()) {
		onScopeDispose(() => {
			resetTreeNodeCache(true)
		})
	}

	const invalidateCache = () => {
		pendingPageSwitch = false
		cacheGeneration++
		dataVersion++
		loadedPages.clear()
		pendingPages.clear()
		if (failedPages.value.size > 0) failedPages.value = new Map()
		windowError.value = null
		abortActiveFetch()
		const dp = dpBridge.rawProvider
		const nextExpandedSig = getExpandedSignature(dp)
		if (nextExpandedSig === lastExpandedSig) {
			resetTreeNodeCache(false)
		} else {
			lastExpandedSig = nextExpandedSig
		}
		const curPage = dpBridge.currentPage.value || unwrapRefLike(dp?.currentPage) || 1
		const ps = effectivePageSize.value
		writeRowsToCache(pageRows.value, curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0, true)
		if (Array.isArray(pageRows.value) && pageRows.value.length > 0) loadedPages.add(curPage)
		snapshot = buildSnapshot(dp)
		if (typeof window !== 'undefined' && toValue(options.virtualScroll)) ensureVisiblePagesLoaded()
	}

	const hasEncryptedRowValues = (rows: T[], dp: IDataProviderLike | null | undefined): boolean => {
		if (!Array.isArray(rows) || rows.length === 0) return false
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i]
			if (!row || typeof row !== 'object') continue
			const values = Object.values(row as Record<string, unknown>)
			for (let j = 0; j < values.length; j++) {
				if (detectEncryptedCellValue(values[j], dp)) return true
			}
		}
		return false
	}

	watch([dpBridge.stateVersion, pageRows], () => {
		const dp = dpBridge.rawProvider
		let action = getStateClassification(dp)
		if (
			action === 'invalidate' &&
			pendingPageSwitch &&
			!dpBridge.loading.value &&
			dp === snapshot.provider &&
			resolveProviderAllDataRef(dp) === snapshot.allDataRef &&
			customChangeCount === snapshot.customChangeCount
		) {
			action = 'pageSwitch'
			pendingPageSwitch = false
		}
		if (action === 'invalidate') {
			invalidateCache()
			return
		}
		if (action === 'pageSwitch') {
			const policy = resolveVirtualEncryptionCachePolicy(dp)
			deliveredIndexCache.value = new Map()
			loadedPages.clear()
			pendingPages.clear()
			if (failedPages.value.size > 0) failedPages.value = new Map()
			windowError.value = null
			abortActiveFetch()
			const curPage = dpBridge.currentPage.value || unwrapRefLike(dp?.currentPage) || 1
			const ps = effectivePageSize.value
			const startIdx = curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0
			const isPendingAsyncPage =
				dpBridge.loading.value ||
				pageRows.value === snapshot.pageRowsRef ||
				(policy.isEncrypted && hasEncryptedRowValues(pageRows.value, dp))
			if (isPendingAsyncPage) {
				pendingPageSwitch = true
				if (policy.evictOffscreen) {
					writeRowsToCache([], startIdx, true)
				}
			} else {
				pendingPageSwitch = false
				if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
					writeRowsToCache(pageRows.value, startIdx, policy.evictOffscreen)
					loadedPages.add(curPage)
				} else if (policy.evictOffscreen) {
					writeRowsToCache([], startIdx, true)
				}
			}
		}
		snapshot = buildSnapshot(dp)
	})

	watch([dpBridge.filter, dpBridge.sortList, dpBridge.filterSortVersion], () => {
		resetTreeNodeCache(true)
		invalidateCache()
	})
	watch(() => dpBridge.rawProvider, (newDp) => {
		lastExpandedSig = getExpandedSignature(newDp)
		resetTreeNodeCache(true)
		invalidateCache()
	})

	const displayRows = computed<T[]>(() => {
		if (!toValue(options.virtualScroll)) return pageRows.value
		const _ver = dpBridge.stateVersion.value
		const start = startIndex.value
		const end = endIndex.value
		const count = Math.max(0, end - start)
		if (count === 0) return []

		const rawAll = datasetItems.value
		const items = visibleItems.value
		const dp = dpBridge.rawProvider
		const staleState = getStateClassification(dp) === 'invalidate'
		const cache = staleState ? null : deliveredRowsCache.value
		const indexCache = staleState ? null : deliveredIndexCache.value
		const hasRefDecrypt = dp && typeof dp.getDecryptedRow === 'function'
		const idKey = rowIdKey.value

		const ps = effectivePageSize.value
		const result = new Array<T>(count)
		for (let i = 0; i < count; i++) {
			const absIdx = start + i
			const rowPage = ps > 0 ? Math.floor(absIdx / ps) + 1 : 1
			const item = absIdx < rawAll.length ? rawAll[absIdx] : (i < items.length ? items[i] : undefined)
			if (item !== undefined && item !== null) {
				const id = extractVirtualRowId(item, idKey)
				if (cache !== null && id !== undefined && id !== null && cache.has(id) && deliveredRowVersions.get(id) === dataVersion) {
					result[i] = cache.get(id)!
					continue
				}
				if (hasRefDecrypt && typeof item === 'object') {
					const decrypted = dp.getDecryptedRow!(item) as T | undefined
					if (decrypted) {
						result[i] = decrypted
						continue
					}
				}
				if (failedPages.value.has(rowPage)) {
					result[i] = { __error: true, __skeleton: false, error: failedPages.value.get(rowPage) } as unknown as T
					continue
				}
				result[i] = item
				continue
			}
			if (indexCache !== null && indexCache.has(absIdx)) {
				result[i] = indexCache.get(absIdx)!
				continue
			}
			if (failedPages.value.has(rowPage)) {
				result[i] = { __error: true, __skeleton: false, error: failedPages.value.get(rowPage) } as unknown as T
				continue
			}
			result[i] = { __encrypted: true, __skeleton: true } as unknown as T
		}
		return result
	})

	const isCellEncrypted = (val: unknown): boolean => detectEncryptedCellValue(val, dpBridge.rawProvider)

	const selectedRows: Ref<T[]> = options.selectedRows ?? (ref<T[]>([]) as Ref<T[]>)
	const selectAll: Ref<boolean> = options.selectAll ?? ref<boolean>(false)
	const unselectedRows: Ref<T[]> = options.unselectedRows ?? (ref<T[]>([]) as Ref<T[]>)
	const selectAllFilter = ref<string | null>(null)

	const effectiveSelectAllScope = computed<'page' | 'dataset'>(() => {
		if (toValue(options.virtualScroll)) {
			if (toValue(options.selectAllScope) === 'page') {
				console.warn('[useVirtualDataset] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
			}
			return 'dataset'
		}
		return toValue(options.selectAllScope) || 'page'
	})

	const getRowKey = (row: T | object | string | number | null | undefined, index: number): string | number => {
		const idKey = rowIdKey.value
		const r = row && typeof row === 'object' ? (row as IVirtualTreeRow) : undefined
		const keyVal = r?.[idKey]
		if (keyVal !== undefined && keyVal !== null) return keyVal as string | number
		if (r && r.id !== undefined && r.id !== null) return r.id as string | number
		if (r && r._id !== undefined && r._id !== null) return r._id as string | number
		const absIndex = toValue(options.virtualScroll) ? startIndex.value + index : index
		if (r && (r.__skeleton || r.__error)) return `__placeholder_${absIndex}`
		return absIndex
	}

	const selectedRowIds = computed<Set<unknown>>(() => buildSelectionIdSet(selectedRows.value, rowIdKey.value))
	const unselectedRowIds = computed<Set<unknown>>(() => buildSelectionIdSet(unselectedRows.value, rowIdKey.value))

	const isDatasetSelectAllActive = computed<boolean>(() => {
		if (effectiveSelectAllScope.value !== 'dataset' || !selectAll.value) return false
		return selectAllFilter.value === null || selectAllFilter.value === JSON.stringify(activeFilter.value)
	})

	const syncTreeNodesAndPendingSelection = () => {
		if (isPropagatingTreeSelection) return
		const dp = dpBridge.rawProvider
		if (!isTreeDataProvider(dp)) return

		const idKey = rowIdKey.value
		const loadedRows: T[] = []
		for (const r of datasetItems.value || []) {
			const rec = r && typeof r === 'object' ? (r as IVirtualTreeRow) : undefined
			if (rec && !rec.__skeleton && !rec.__error) loadedRows.push(r)
		}
		for (const r of deliveredRowsCache.value.values()) {
			const rec = r && typeof r === 'object' ? (r as IVirtualTreeRow) : undefined
			if (rec && !rec.__skeleton && !rec.__error) loadedRows.push(r)
		}

		const policy = resolveVirtualEncryptionCachePolicy(dp)
		const newlyArrivedRows: T[] = []
		for (const r of loadedRows) {
			const id = extractVirtualRowId(r, idKey)
			if (id === null || id === undefined) continue
			knownTreeNodesById.set(id, policy.isEncrypted ? createTreeNodeSkeleton(r, idKey, dp?.parentKey) : r)
			if (!seenTreeNodeIds.has(id)) {
				seenTreeNodeIds.add(id)
				newlyArrivedRows.push(r)
			}
		}

		const graph = buildTreeSelectionGraph(dp, datasetItems.value || [], idKey, [
			...deliveredRowsCache.value.values(),
			...knownTreeNodesById.values()
		])

		for (const r of loadedRows) {
			const id = extractVirtualRowId(r, idKey)
			if (id === null || id === undefined) continue
			const rec = r && typeof r === 'object' ? (r as IVirtualTreeRow) : undefined
			const meta = rec?.__treeNode
			const declaresChildren = Boolean(meta?.hasChildren ?? rec?.hasChildren)
			if (!declaresChildren) continue
			if (meta?.isExpanded !== false && !hasDirectUnloadedChildren(r, graph, dp)) {
				verifiedCompleteParents.add(id)
			} else if (meta?.isExpanded !== false && hasDirectUnloadedChildren(r, graph, dp)) {
				verifiedCompleteParents.delete(id)
			}
		}

		if (newlyArrivedRows.length === 0) return

		if (isDatasetSelectAllActive.value && pendingUnselectedParents.size > 0) {
			const currentUnselectedIds = buildSelectionIdSet(unselectedRows.value, idKey)
			const toExclude: T[] = []
			for (const r of newlyArrivedRows) {
				const rId = resolveSelectionRowId(r, idKey)
				if (currentUnselectedIds.has(rId) || currentUnselectedIds.has(r)) continue
				const ancs = getTreeAncestorIds(r, dp, graph.orderedRows, idKey, graph)
				const matched = ancs.some(ancId => pendingUnselectedParents.has(ancId) && currentUnselectedIds.has(ancId))
				if (matched) {
					currentUnselectedIds.add(rId)
					toExclude.push(r)
					if (hasDirectUnloadedChildren(r, graph, dp, verifiedCompleteParents) || dp?.isBatchLoading) {
						pendingUnselectedParents.add(rId)
					}
				}
			}
			if (toExclude.length > 0) {
				isPropagatingTreeSelection = true
				try {
					unselectedRows.value = [...(unselectedRows.value || []), ...toExclude]
					options.onTreeSelectionSync?.({ unselectedRows: unselectedRows.value })
				} finally {
					isPropagatingTreeSelection = false
				}
			}
		} else if (!isDatasetSelectAllActive.value && pendingSelectedParents.size > 0) {
			const currentSelectedIds = buildSelectionIdSet(selectedRows.value, idKey)
			const toSelect: T[] = []
			for (const r of newlyArrivedRows) {
				const rId = resolveSelectionRowId(r, idKey)
				if (currentSelectedIds.has(rId) || currentSelectedIds.has(r)) continue
				const ancs = getTreeAncestorIds(r, dp, graph.orderedRows, idKey, graph)
				const matched = ancs.some(ancId => pendingSelectedParents.has(ancId) && currentSelectedIds.has(ancId))
				if (matched) {
					currentSelectedIds.add(rId)
					toSelect.push(r)
					if (hasDirectUnloadedChildren(r, graph, dp, verifiedCompleteParents) || dp?.isBatchLoading) {
						pendingSelectedParents.add(rId)
					}
				}
			}
			if (toSelect.length > 0) {
				isPropagatingTreeSelection = true
				try {
					selectedRows.value = [...(selectedRows.value || []), ...toSelect]
					options.onTreeSelectionSync?.({ selectedRows: selectedRows.value })
				} finally {
					isPropagatingTreeSelection = false
				}
			}
		}
	}

	watch(
		[datasetItems, deliveredRowsCache, () => dpBridge.stateVersion.value],
		() => syncTreeNodesAndPendingSelection(),
		{ immediate: true, flush: 'sync' }
	)

	const treeSelectionGraph = computed(() => {
		const _ver = dpBridge.stateVersion.value
		const dp = dpBridge.rawProvider
		const baseRows = datasetItems.value || []
		const extra = [
			...deliveredRowsCache.value.values(),
			...knownTreeNodesById.values(),
			...(selectedRows.value || []),
			...(unselectedRows.value || [])
		]
		return buildTreeSelectionGraph(dp, baseRows, rowIdKey.value, extra)
	})

	const treeSelectionEvaluator = computed(() =>
		createTreeSelectionEvaluator({
			graph: treeSelectionGraph.value,
			dp: dpBridge.rawProvider,
			selectAllActive: isDatasetSelectAllActive.value,
			selectedRowIds: selectedRowIds.value,
			unselectedRowIds: unselectedRowIds.value,
			verifiedCompleteParents
		})
	)

	const isRowSelected = (row: T | object | string | number): boolean => {
		if (!isDatasetSelectAllActive.value && effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
			const idKey = rowIdKey.value
			const r = row && typeof row === 'object' ? (row as IVirtualTreeRow) : undefined
			const rowId = r?.[idKey] ?? r?.id ?? r?._id ?? row
			if (unselectedRowIds.value.has(rowId) || unselectedRowIds.value.has(row)) return false
		}
		return treeSelectionEvaluator.value(row as T).selected
	}

	const isRowIndeterminate = (row: T | object | string | number): boolean => {
		return treeSelectionEvaluator.value(row as T).indeterminate
	}

	const pageSelectedCount = computed<number>(() => {
		if (!datasetItems.value || datasetItems.value.length === 0) return 0
		let count = 0
		const evaluate = treeSelectionEvaluator.value
		for (const r of datasetItems.value) {
			if (evaluate(r).selected) count++
		}
		return count
	})

	const anyPageRowIndeterminate = computed<boolean>(() => {
		if (!datasetItems.value || datasetItems.value.length === 0) return false
		const evaluate = treeSelectionEvaluator.value
		for (const r of datasetItems.value) {
			if (evaluate(r).indeterminate) return true
		}
		return false
	})

	const isAllSelected = computed<boolean>(() => {
		const total = datasetItems.value.length
		if (total === 0) return false
		if (isDatasetSelectAllActive.value) {
			return unselectedRows.value.length === 0
		}
		return pageSelectedCount.value === total
	})

	const isIndeterminate = computed<boolean>(() => {
		const total = datasetItems.value.length
		if (total === 0 || isAllSelected.value) return false
		if (isDatasetSelectAllActive.value) {
			return unselectedRows.value.length > 0
		}
		return (pageSelectedCount.value > 0 && pageSelectedCount.value < total) || anyPageRowIndeterminate.value
	})

	const handleSelectAll = () => {
		if (datasetItems.value.length === 0) return
		if (effectiveSelectAllScope.value === 'dataset') {
			const nextAll = !isAllSelected.value
			selectAll.value = nextAll
			selectAllFilter.value = nextAll ? JSON.stringify(activeFilter.value) : null
			unselectedRows.value = []
			selectedRows.value = []
			pendingSelectedParents.clear()
			pendingUnselectedParents.clear()
			return
		}
		const wasAllSelected = isAllSelected.value
		const dp = dpBridge.rawProvider
		const graph = treeSelectionGraph.value
		const idKey = rowIdKey.value
		selectedRows.value = computePageScopedSelectAllRows(
			datasetItems.value, selectedRows.value || [], selectedRowIds.value,
			dp, idKey, wasAllSelected, graph, verifiedCompleteParents
		)
		if (wasAllSelected) {
			for (const r of datasetItems.value) {
				for (const b of getTreeBranchRows(r, dp, datasetItems.value, idKey, graph)) {
					pendingSelectedParents.delete(resolveSelectionRowId(b, idKey))
				}
				for (const ancId of getTreeAncestorIds(r, dp, datasetItems.value, idKey, graph)) {
					pendingSelectedParents.delete(ancId)
				}
			}
		} else {
			for (const r of datasetItems.value) {
				for (const b of getTreeBranchRows(r, dp, datasetItems.value, idKey, graph)) {
					const bId = resolveSelectionRowId(b, idKey)
					if (hasDirectUnloadedChildren(b, graph, dp, verifiedCompleteParents) || dp?.isBatchLoading) {
						pendingSelectedParents.add(bId)
					}
				}
			}
		}
		unselectedRows.value = []
		selectAll.value = false
	}

	const toggleRow = (row: T | object | string | number) => {
		const next = computeNextTreeToggleState({
			row: row as T,
			graph: treeSelectionGraph.value,
			dp: dpBridge.rawProvider,
			idKey: rowIdKey.value,
			selectAllActive: isDatasetSelectAllActive.value,
			currentSelectedRows: selectedRows.value || [],
			currentUnselectedRows: unselectedRows.value || [],
			selectedRowIds: selectedRowIds.value,
			unselectedRowIds: unselectedRowIds.value,
			isCurrentlySelected: isRowSelected(row),
			pendingSelectedParents,
			pendingUnselectedParents,
			verifiedCompleteParents
		})
		if (next.unselectedRows !== undefined) {
			unselectedRows.value = next.unselectedRows
		}
		if (next.selectedRows !== undefined) {
			selectedRows.value = next.selectedRows
		}
	}

	const focusedIndex = ref<number>(-1)
	const theadStickyOffset = options.theadStickyOffset ?? 40

	const getDynamicRowOffsetAndHeight = (index: number, fn: (row: T, index: number) => number) => {
		let top = 0
		for (let i = 0; i < index; i++) {
			const item = (deliveredIndexCache.value.get(i) ?? datasetItems.value[i]) as T
			const rawH = fn(item, i)
			top += typeof rawH === 'number' && Number.isFinite(rawH) && rawH > 0 ? rawH : 40
		}
		const targetItem = (deliveredIndexCache.value.get(index) ?? datasetItems.value[index]) as T
		const rawTargetH = fn(targetItem, index)
		return {
			top,
			height: typeof rawTargetH === 'number' && Number.isFinite(rawTargetH) && rawTargetH > 0 ? rawTargetH : 40
		}
	}

	const ensureVisible = (index: number) => {
		const total = virtualTotalCount.value
		if (total === 0) return
		const itemHeightOpt = resolveItemHeightOption()
		const vpH = resolveDomViewportHeight(containerRef.value, viewportHeight.value, toValue(options.viewportHeight) ?? toValue(options.containerHeight))
		let rowTop: number
		let rowBottom: number
		if (typeof itemHeightOpt === 'function') {
			const { top, height } = getDynamicRowOffsetAndHeight(index, itemHeightOpt)
			rowTop = top
			rowBottom = top + height
		} else {
			const itemH = resolveDomItemHeight(containerRef.value, itemHeightOpt)
			rowTop = index * itemH
			rowBottom = rowTop + itemH
		}

		if (rowTop < scrollTop.value) {
			scrollToIndex(index, 'auto', index > 0 ? resolveDomTheadOffset(containerRef.value, theadStickyOffset) : 0)
		} else if (rowBottom > scrollTop.value + vpH) {
			const targetScroll = Math.max(0, rowBottom - vpH)
			scrollTop.value = targetScroll
			if (containerRef.value) containerRef.value.scrollTop = targetScroll
		}
	}

	const handleKeyDown = (e: KeyboardEvent) => {
		if (!toValue(options.virtualScroll)) return
		const total = virtualTotalCount.value
		if (total === 0) return
		const itemHeightOpt = resolveItemHeightOption()
		const vpH = resolveDomViewportHeight(containerRef.value, viewportHeight.value, toValue(options.viewportHeight) ?? toValue(options.containerHeight))
		let firstInView = 0
		let lastInView = total - 1
		let pageStep: number
		if (typeof itemHeightOpt === 'function') {
			let acc = 0
			let foundFirst = false
			for (let i = 0; i < total; i++) {
				const item = (deliveredIndexCache.value.get(i) ?? datasetItems.value[i]) as T
				const rawH = itemHeightOpt(item, i)
				const h = typeof rawH === 'number' && Number.isFinite(rawH) && rawH > 0 ? rawH : 40
				if (!foundFirst && acc + h > scrollTop.value) {
					firstInView = i
					foundFirst = true
				}
				if (acc + h <= scrollTop.value + vpH) {
					lastInView = i
				} else if (foundFirst) {
					break
				}
				acc += h
			}
			pageStep = Math.max(1, lastInView - firstInView)
		} else {
			const itemH = resolveDomItemHeight(containerRef.value, itemHeightOpt)
			firstInView = Math.max(0, Math.min(total - 1, Math.floor(scrollTop.value / itemH)))
			lastInView = Math.max(firstInView, Math.min(total - 1, Math.floor((scrollTop.value + vpH) / itemH) - 1))
			pageStep = Math.max(1, Math.floor(vpH / itemH))
		}
		const next = computeNextKeyboardFocusIndex({
			key: e.key,
			currentFocus: focusedIndex.value,
			total,
			firstInView,
			lastInView,
			pageStep
		})
		if (!next) return
		e.preventDefault()
		focusedIndex.value = next.nextIndex
		if (next.scrollMode === 'home') scrollToIndex(0, 'auto', 0)
		else if (next.scrollMode === 'end') scrollToIndex(total - 1, 'auto', theadStickyOffset)
		else ensureVisible(next.nextIndex)
	}

	return {
		datasetItems, inMemoryDatasetRows, datatableItems: datasetItems, displayRows, visibleItems,
		startIndex, endIndex, topSpacerHeight, bottomSpacerHeight, totalHeight,
		scrollTop, viewportHeight, containerRef, onScroll, scrollToIndex, containerCssVars,
		deliveredRowsCache, invalidateCache, ensureVisiblePagesLoaded, isCellEncrypted,
		rowIdKey, getRowKey, selectedRows, selectAll, unselectedRows, effectiveSelectAllScope,
		selectedRowIds, unselectedRowIds, isRowSelected, isRowIndeterminate, pageSelectedCount, isAllSelected,
		isIndeterminate, handleSelectAll, toggleRow,
		focusedIndex, handleKeyDown, ensureVisible,
		get rawProvider() { return dpBridge.rawProvider },
		pageData: dpBridge.pageData, pageRows, rowCount: dpBridge.rowCount, dpRowCount: dpBridge.rowCount,
		isRowCountApproximate: dpBridge.isRowCountApproximate,
		rowCountMeta: dpBridge.rowCountMeta, dpRowCountMeta: dpBridge.rowCountMeta,
		filter: dpBridge.filter, dpFilter: dpBridge.filter, activeFilter,
		sortList: dpBridge.sortList, dpSortList: dpBridge.sortList,
		loading: dpBridge.loading, dpLoading: dpBridge.loading,
		initialLoad: dpBridge.initialLoad, dpInitialLoad: dpBridge.initialLoad, isLoading,
		error,
		stateVersion: dpBridge.stateVersion, dpStateVersion: dpBridge.stateVersion,
		filterSortVersion: dpBridge.filterSortVersion, dpFilterSortVersion: dpBridge.filterSortVersion,
		currentPage: dpBridge.currentPage, dpCurrentPage: dpBridge.currentPage,
		pageSize: dpBridge.pageSize, dpPageSize: dpBridge.pageSize,
		effectivePageSize, dpFields,
		setCurrentPage: dpBridge.setCurrentPage, setPageSize: dpBridge.setPageSize,
		setFilter: dpBridge.setFilter, setSortList: dpBridge.setSortList,
		refresh: dpBridge.refresh, loadPageData: dpBridge.loadPageData, retry,
		virtualTotalCount,
		getState: dpBridge.getState, setState: dpBridge.setState
	}
}
