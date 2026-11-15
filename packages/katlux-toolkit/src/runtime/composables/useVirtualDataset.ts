import {
	ref,
	shallowRef,
	computed,
	unref,
	isRef,
	toValue,
	watch,
	onScopeDispose,
	type Ref,
	type ComputedRef,
	type ShallowRef,
	type MaybeRefOrGetter
} from 'vue'
import { isEncrypted, type IDataFilter, type IDataSort, type TDataRow, type IDataProviderState } from '@katlux/providers'
import { useVirtualScroll, type IUseVirtualScrollReturn } from './useVirtualScroll'
import { useDataProvider, type IUseDataProviderReturn } from './useDataProvider'

export interface IUseVirtualDatasetOptions<T = any> {
	/**
	 * Data provider instance, reactive ref to data provider, getter function,
	 * or an already initialized useDataProvider return object.
	 */
	dataProvider?: MaybeRefOrGetter<any> | IUseDataProviderReturn<T>

	/** Enable or disable virtualization. When false, acts as standard paginated dataset. */
	virtualScroll?: MaybeRefOrGetter<boolean | undefined>

	/** Height of each item in px (default: 40) or dynamic calculation callback */
	itemHeight?: MaybeRefOrGetter<number | ((item: T, index: number) => number) | undefined>

	/** Viewport height of the scroll container in px (default: 500) */
	viewportHeight?: MaybeRefOrGetter<number | undefined>

	/** Viewport height alias (same as viewportHeight) */
	containerHeight?: MaybeRefOrGetter<number | undefined>

	/** Number of buffer items above and below visible window (default: 5) */
	buffer?: MaybeRefOrGetter<number | undefined>

	/** Page size override (falls back to provider pageSize, then 10) */
	pageSize?: MaybeRefOrGetter<number | undefined>

	/** Primary key field name (default: provider.idKey || 'id') */
	idKey?: MaybeRefOrGetter<string | undefined>

	/** Columns count for grid layouts (default: 1) */
	columns?: MaybeRefOrGetter<number | undefined>

	/** Distance from bottom in px to trigger infinite/streaming load (default: 100) */
	scrollThreshold?: MaybeRefOrGetter<number | undefined>

	/** Callback fired when user scrolls near the bottom */
	onThresholdReach?: () => void

	/** Thead sticky offset in px for keyboard scroll calculation (default: 40) */
	theadStickyOffset?: number

	// --- Selection Bridge Options ---
	/** Two-way bound or reactive array of selected rows */
	selectedRows?: Ref<any[]>

	/** Two-way bound or reactive flag for select-all state */
	selectAll?: Ref<boolean>

	/** Two-way bound or reactive array of unselected rows (exclusion list for dataset scope) */
	unselectedRows?: Ref<any[]>

	/** Selection scope ('page' or 'dataset'). Note: virtual mode automatically enforces 'dataset' */
	selectAllScope?: MaybeRefOrGetter<'page' | 'dataset' | undefined>
}

export interface IUseVirtualDatasetReturn<T = any> {
	// Virtual Scroll & Projection
	datasetItems: ComputedRef<T[]>
	datatableItems: ComputedRef<T[]>
	displayRows: ComputedRef<T[]>
	visibleItems: ComputedRef<T[]>
	startIndex: ComputedRef<number>
	endIndex: ComputedRef<number>
	topSpacerHeight: ComputedRef<number>
	bottomSpacerHeight: ComputedRef<number>
	totalHeight: ComputedRef<number>
	scrollTop: Ref<number>
	viewportHeight: Ref<number>
	containerRef: Ref<HTMLElement | null>
	onScroll: (e: Event | UIEvent) => void
	scrollToIndex: (index: number, behavior?: ScrollBehavior, offset?: number) => void
	containerCssVars: ComputedRef<Record<string, string>>

	// Delivered Rows Cache & Decryption
	deliveredRowsCache: ShallowRef<Map<any, T>>
	invalidateCache: () => void
	ensureVisiblePagesLoaded: () => void
	isCellEncrypted: (val: any) => boolean

	// Selection Bridge
	rowIdKey: ComputedRef<string>
	getRowKey: (row: any, index: number) => string | number
	selectedRows: Ref<any[]>
	selectAll: Ref<boolean>
	unselectedRows: Ref<any[]>
	effectiveSelectAllScope: ComputedRef<'page' | 'dataset'>
	selectedRowIds: ComputedRef<Set<any>>
	unselectedRowIds: ComputedRef<Set<any>>
	isRowSelected: (row: any) => boolean
	pageSelectedCount: ComputedRef<number>
	isAllSelected: ComputedRef<boolean>
	isIndeterminate: ComputedRef<boolean>
	handleSelectAll: () => void
	toggleRow: (row: any) => void

	// Keyboard Navigation Bridge
	focusedIndex: Ref<number>
	handleKeyDown: (e: KeyboardEvent) => void
	ensureVisible: (index: number) => void

	// Provider State Bridge (from useDataProvider)
	rawProvider: any
	pageData: ShallowRef<T[]>
	pageRows: ComputedRef<T[]>
	rowCount: Ref<number>
	dpRowCount: Ref<number>
	filter: Ref<IDataFilter | null>
	dpFilter: Ref<IDataFilter | null>
	activeFilter: ComputedRef<IDataFilter | null>
	sortList: Ref<IDataSort[]>
	dpSortList: Ref<IDataSort[]>
	loading: Ref<boolean>
	dpLoading: Ref<boolean>
	initialLoad: Ref<boolean>
	dpInitialLoad: Ref<boolean>
	isLoading: ComputedRef<boolean>
	error: Ref<any>
	dpError: Ref<any>
	stateVersion: Ref<number>
	dpStateVersion: Ref<number>
	filterSortVersion: Ref<number>
	dpFilterSortVersion: Ref<number>
	currentPage: Ref<number>
	dpCurrentPage: Ref<number>
	pageSize: Ref<number>
	dpPageSize: Ref<number>
	effectivePageSize: ComputedRef<number>
	dpFields: ComputedRef<string[]>
	setCurrentPage: (page: number) => void
	setPageSize: (size: number) => void
	setFilter: (filter: IDataFilter | null, immediate?: boolean) => void | Promise<void>
	setSortList: (sortList: IDataSort[], immediate?: boolean) => void | Promise<void>
	refresh: () => Promise<void> | void
	loadPageData: () => Promise<void> | void
	getState: () => IDataProviderState<T>
	setState: (partial: Partial<IDataProviderState<T>>) => void
}

function isUseDataProviderReturn<T>(val: any): val is IUseDataProviderReturn<T> {
	return (
		val !== null &&
		typeof val === 'object' &&
		'pageData' in val &&
		isRef(val.pageData) &&
		'stateVersion' in val &&
		isRef(val.stateVersion)
	)
}

export function getTreeBranchRows(row: any, dp: any, fallbackRows: any[], idKey: string): any[] {
	if (!dp || (!('parentKey' in dp) && typeof dp.toggleNode !== 'function')) {
		return [row]
	}
	const parentKey = dp.parentKey || 'parentId'
	const sourceRows: any[] = unref(dp.allData) || fallbackRows || []
	const getId = (r: any) => r?.__treeNode?.id ?? r?.[idKey] ?? r?.id ?? r?._id
	const rootId = getId(row)
	if (rootId === null || rootId === undefined) return [row]

	const childrenByParent = new Map<any, any[]>()
	for (const r of sourceRows) {
		const pId = r?.__treeNode?.parentId ?? r?.[parentKey]
		if (pId === null || pId === undefined) continue
		let list = childrenByParent.get(pId)
		if (!list) {
			list = []
			childrenByParent.set(pId, list)
		}
		list.push(r)
	}

	const result: any[] = [row]
	const visited = new Set<any>([rootId])
	const queue: any[] = [rootId]
	while (queue.length > 0) {
		const curr = queue.shift()
		for (const child of childrenByParent.get(curr) || []) {
			const cId = getId(child)
			if (cId !== null && cId !== undefined && !visited.has(cId)) {
				visited.add(cId)
				result.push(child)
				queue.push(cId)
			}
		}
	}
	return result
}

export function getTreeAncestorIds(row: any, dp: any, fallbackRows: any[], idKey: string): any[] {
	if (!dp || (!('parentKey' in dp) && typeof dp.toggleNode !== 'function')) return []
	const parentKey = dp.parentKey || 'parentId'
	const sourceRows: any[] = unref(dp.allData) || fallbackRows || []
	const getId = (r: any) => r?.__treeNode?.id ?? r?.[idKey] ?? r?.id ?? r?._id
	const parentById = new Map<any, any>()
	for (const r of sourceRows) {
		const id = getId(r)
		if (id !== null && id !== undefined) parentById.set(id, r?.__treeNode?.parentId ?? r?.[parentKey] ?? null)
	}

	const ancestors: any[] = []
	const startId = getId(row)
	const visited = new Set<any>([startId])
	let currParent = row?.__treeNode?.parentId ?? row?.[parentKey] ?? parentById.get(startId) ?? null
	while (currParent !== null && currParent !== undefined && !visited.has(currParent)) {
		visited.add(currParent)
		ancestors.push(currParent)
		currParent = parentById.get(currParent) ?? null
	}
	return ancestors
}

/**
 * useVirtualDataset
 *
 * Centralized composable bridge connecting Katlux DataProviders with
 * virtual scrolling, row delivery caching, decryption retention,
 * page slice queueing, keyboard navigation, and dataset selection.
 */
export function useVirtualDataset<T = any>(
	options: IUseVirtualDatasetOptions<T>
): IUseVirtualDatasetReturn<T> {
	// 1. Resolve DataProvider bridge
	const resolveRawProvider = (): any => {
		if (isUseDataProviderReturn<T>(options.dataProvider)) {
			return options.dataProvider.rawProvider
		}
		return toValue(options.dataProvider)
	}

	const rawProvider = resolveRawProvider()
	const initialPageSize = toValue(options.pageSize) ?? (rawProvider as any)?.pageSize ?? 10
	const datasetPageSize = ref<number>(initialPageSize)

	if (options.pageSize !== undefined && (isRef(options.pageSize) || typeof options.pageSize === 'function')) {
		watch(() => toValue(options.pageSize), (newVal) => {
			if (newVal !== undefined && newVal !== datasetPageSize.value) {
				datasetPageSize.value = newVal
			}
		})
	}

	const dpBridge: IUseDataProviderReturn<T> = isUseDataProviderReturn<T>(options.dataProvider)
		? options.dataProvider
		: useDataProvider<T>(() => resolveRawProvider(), {
			pageSize: datasetPageSize
		})

	// 2. Extra event listener bridge for providers implementing EventEmitter pattern (e.g. dp.on('change', ...))
	let customChangeCount = 0
	let customUnsub: (() => void) | null = null
	const attachCustomProviderListener = (dp: any) => {
		if (customUnsub) {
			try { customUnsub() } catch { }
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
			} catch { }
		}
	}

	attachCustomProviderListener(resolveRawProvider())

	try {
		onScopeDispose(() => {
			if (customUnsub) {
				try { customUnsub() } catch { }
				customUnsub = null
			}
		})
	} catch {
		// Outside effect scope (e.g. testing)
	}

	if (isRef(options.dataProvider) || typeof options.dataProvider === 'function') {
		watch(resolveRawProvider, (newDp) => {
			attachCustomProviderListener(newDp)
		})
	}

	// 3. Normalized reactive aliases
	const pageRows = computed<T[]>(() => dpBridge.pageData.value || [])
	const activeFilter = computed<IDataFilter | null>(() => {
		return dpBridge.filter.value || (dpBridge.rawProvider as any)?.filter || null
	})

	const effectivePageSize = computed<number>(() => {
		const ps = toValue(options.pageSize) ?? dpBridge.pageSize.value ?? (dpBridge.rawProvider as any)?.pageSize
		return typeof ps === 'number' && ps > 0 ? ps : 10
	})

	const isLoading = computed<boolean>(() => {
		return dpBridge.loading.value || dpBridge.initialLoad.value || false
	})

	const dpFields = computed<string[]>(() => {
		const _ver = dpBridge.stateVersion.value
		const bridgeFields = (dpBridge as any).fields?.value
		if (Array.isArray(bridgeFields) && bridgeFields.length > 0) return bridgeFields
		const rawFields = (dpBridge.rawProvider as any)?.fields
		if (Array.isArray(rawFields) && rawFields.length > 0) return rawFields
		if (pageRows.value.length > 0 && pageRows.value[0]) {
			return Object.keys(pageRows.value[0]).filter(k => !k.startsWith('__'))
		}
		return []
	})

	const rowIdKey = computed<string>(() => {
		return toValue(options.idKey) || (dpBridge.rawProvider as any)?.idKey || 'id'
	})

	// Avoid invoking dynamic height callbacks `(item, index) => number` as 0-arg Vue getters via toValue()
	const resolveItemHeightOption = (): number | ((item: T, index: number) => number) | undefined => {
		const raw = unref(options.itemHeight)
		if (typeof raw === 'function' && raw.length === 0) {
			return (raw as () => number | ((item: T, index: number) => number) | undefined)()
		}
		return raw as number | ((item: T, index: number) => number) | undefined
	}

	// 4. Data source for virtualization: full items array when virtualScroll is true
	const datasetItems = computed<T[]>(() => {
		// Reactive dependency on provider state updates
		const _ver = dpBridge.stateVersion.value
		const currentRows = pageRows.value
		const dp = dpBridge.rawProvider
		const isVirtual = Boolean(toValue(options.virtualScroll))

		if (isVirtual && dp) {
			if (Array.isArray(dp.rowMap)) return dp.rowMap
			if (Array.isArray(dp.rowMap?.value)) return dp.rowMap.value
			if (Array.isArray(dp.allVisibleRows)) return dp.allVisibleRows
			if (Array.isArray(dp.allVisibleRows?.value)) return dp.allVisibleRows.value
			if (Array.isArray(dp.allVisibleNodes)) return dp.allVisibleNodes
			if (Array.isArray(dp.allVisibleNodes?.value)) return dp.allVisibleNodes.value
			if (Array.isArray(dp.visibleRows)) return dp.visibleRows
			if (Array.isArray(dp.visibleRows?.value)) return dp.visibleRows.value
			if (Array.isArray(dp.filteredData?.value)) return dp.filteredData.value
			if (Array.isArray(dp.filteredData)) return dp.filteredData
			if (Array.isArray(dp.allData?.value)) return dp.allData.value
			if (Array.isArray(dp.allData)) return dp.allData
			if (Array.isArray(dp.data)) return dp.data
		}
		return currentRows
	})

	// 5. Virtual scroll windowing
	const virtualScrollReturn: IUseVirtualScrollReturn<T> = useVirtualScroll<T>({
		totalCount: computed(() => {
			const _ver = dpBridge.stateVersion.value
			const isVirtual = Boolean(toValue(options.virtualScroll))
			if (isVirtual) {
				const rawDp = dpBridge.rawProvider as any
				if (rawDp?.paginateBy === 'root' && Array.isArray(rawDp.allVisibleRows)) {
					return rawDp.allVisibleRows.length
				}
				const rc = dpBridge.rowCount.value ?? rawDp?.rowCount
				const count = typeof rc === 'number' ? rc : unref(rc)
				if (typeof count === 'number' && (count > 0 || datasetItems.value.length === 0)) return count
				if (Array.isArray(rawDp?.rowMap)) {
					return rawDp.rowMap.length
				}
				return datasetItems.value.length
			}
			return pageRows.value.length
		}),
		items: datasetItems,
		itemHeight: computed(() => resolveItemHeightOption() ?? 40),
		containerHeight: computed(() => toValue(options.viewportHeight) ?? toValue(options.containerHeight) ?? 500),
		buffer: computed(() => toValue(options.buffer) ?? 5),
		virtualScroll: computed(() => !!toValue(options.virtualScroll)),
		columns: options.columns,
		scrollThreshold: options.scrollThreshold,
		onThresholdReach: () => {
			const dp = dpBridge.rawProvider as any
			if (toValue(options.virtualScroll)) {
				const isServerRandomJump = Boolean(
					dp && typeof dp.pageDataHandler === 'function' && startIndex.value > datasetItems.value.length
				)
				if (typeof dp?.loadMore === 'function' && !isServerRandomJump) {
					dp.loadMore()
				}
			} else {
				if (typeof dp?.loadMore === 'function') {
					dp.loadMore()
				} else if (typeof dp?.nextPage === 'function' && dp.hasMore) {
					dp.nextPage()
				}
			}
			options.onThresholdReach?.()
		}
	})

	const {
		visibleItems,
		startIndex,
		endIndex,
		topSpacerHeight,
		bottomSpacerHeight,
		totalHeight,
		scrollTop,
		viewportHeight,
		containerRef,
		onScroll,
		scrollToIndex,
		containerCssVars
	} = virtualScrollReturn

	// 6. Delivered rows caching and page queueing
	const deliveredRowsCache = shallowRef<Map<any, T>>(new Map())
	const deliveredIndexCache = shallowRef<Map<number, T>>(new Map())
	const deliveredRowVersions = new Map<any, number>()
	const requestedPages = new Set<number>()
	let isFetchingPage = false
	const pageQueue: number[] = []
	let cacheGeneration = 0
	let dataVersion = 0

	const resolveAllDataRef = (dp: any) => {
		if (!dp) return undefined
		return dp.allData?.value ?? dp.allData ?? dp.rowMap?.value ?? dp.rowMap ?? dp.data
	}

	let lastSyncedStateVersion = dpBridge.stateVersion.value
	let lastPageRowsRef = pageRows.value
	let lastAllDataRef = resolveAllDataRef(dpBridge.rawProvider)
	let lastLoading = Boolean(dpBridge.loading.value)
	let lastInitialLoad = Boolean(dpBridge.initialLoad.value)
	let lastError = dpBridge.error.value
	let lastRowCount = dpBridge.rowCount.value
	let lastCurrentPage = dpBridge.currentPage.value
	let lastBatchGeneration = (dpBridge.rawProvider as any)?._batchGeneration
	let lastLoadedBatchesSize = (dpBridge.rawProvider as any)?.loadedBatches instanceof Set
		? (dpBridge.rawProvider as any).loadedBatches.size
		: 0
	let lastBatchProgress = (dpBridge.rawProvider as any)?.batchProgress
	let lastIsBatchLoading = Boolean((dpBridge.rawProvider as any)?.isBatchLoading)
	let lastCustomChangeCount = customChangeCount

	const captureProviderSnapshot = (dp: any) => {
		lastSyncedStateVersion = dpBridge.stateVersion.value
		lastPageRowsRef = pageRows.value
		lastAllDataRef = resolveAllDataRef(dp)
		lastLoading = Boolean(dpBridge.loading.value)
		lastInitialLoad = Boolean(dpBridge.initialLoad.value)
		lastError = dpBridge.error.value
		lastRowCount = dpBridge.rowCount.value
		lastCurrentPage = dpBridge.currentPage.value
		lastBatchGeneration = dp?._batchGeneration
		lastLoadedBatchesSize = dp?.loadedBatches instanceof Set ? dp.loadedBatches.size : 0
		lastBatchProgress = dp?.batchProgress
		lastIsBatchLoading = Boolean(dp?.isBatchLoading)
		lastCustomChangeCount = customChangeCount
	}

	const writeRowsToCache = (rows: T[], startIdx: number, reset: boolean) => {
		if (reset) {
			deliveredRowVersions.clear()
		}
		const nextCache = reset ? new Map<any, T>() : new Map(deliveredRowsCache.value)
		const nextIndexCache = reset ? new Map<number, T>() : new Map(deliveredIndexCache.value)
		if (Array.isArray(rows) && rows.length > 0) {
			const idKey = rowIdKey.value
			for (let i = 0; i < rows.length; i++) {
				const r = rows[i]
				nextIndexCache.set(startIdx + i, r)
				const id = (r as any)?.[idKey] ?? (r as any)?.id ?? (r as any)?._id ?? (r as any)?.__treeNode?.id
				if (id !== undefined && id !== null) {
					nextCache.set(id, r)
					deliveredRowVersions.set(id, dataVersion)
				}
			}
		}
		deliveredRowsCache.value = nextCache
		deliveredIndexCache.value = nextIndexCache
	}

	const isProviderAccumulating = (dp: any): boolean => {
		return Boolean(
			dp &&
			(dp._applyingAccumulation ||
				dp._loadMoreInFlight ||
				dp._inFlightLoadMore ||
				dp._isAccumulating ||
				(dp._loadedThroughPage !== null && dp._loadedThroughPage !== undefined))
		)
	}

	const classifyStateChange = (dp: any): 'none' | 'accumulate' | 'pageSwitch' | 'skip' | 'invalidate' => {
		const stateChanged = dpBridge.stateVersion.value !== lastSyncedStateVersion
		const pageChanged = pageRows.value !== lastPageRowsRef
		const allDataChanged = resolveAllDataRef(dp) !== lastAllDataRef
		const customChanged = customChangeCount !== lastCustomChangeCount

		if (!stateChanged && !pageChanged && !allDataChanged && !customChanged) {
			return 'none'
		}

		if (isProviderAccumulating(dp)) {
			return 'accumulate'
		}

		const batchGenNow = dp?._batchGeneration
		const loadedBatchesSizeNow = dp?.loadedBatches instanceof Set ? dp.loadedBatches.size : 0
		const isIncrementalBatchAppend = Boolean(
			dp &&
			dp.batchLoad === 'onDemand' &&
			dp.loadedBatches instanceof Set &&
			batchGenNow === lastBatchGeneration &&
			loadedBatchesSizeNow > lastLoadedBatchesSize
		)
		if (isIncrementalBatchAppend && !customChanged) {
			return 'skip'
		}

		if (dpBridge.currentPage.value !== lastCurrentPage && !allDataChanged && !customChanged) {
			return 'pageSwitch'
		}

		if (pageChanged || allDataChanged || customChanged) {
			return 'invalidate'
		}

		const loadingChanged =
			Boolean(dpBridge.loading.value) !== lastLoading ||
			Boolean(dpBridge.initialLoad.value) !== lastInitialLoad ||
			dpBridge.error.value !== lastError ||
			dp?.batchProgress !== lastBatchProgress ||
			Boolean(dp?.isBatchLoading) !== lastIsBatchLoading
		const rangeInFlightOnly = isFetchingPage

		if (loadingChanged || rangeInFlightOnly) {
			return 'skip'
		}

		return 'invalidate'
	}

	// Seed cache from initial pageRows immediately on setup
	if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
		const dp = dpBridge.rawProvider as any
		const curPage = dpBridge.currentPage.value || dp?.currentPage || 1
		const ps = effectivePageSize.value
		const baseIdx = curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0
		writeRowsToCache(pageRows.value, baseIdx, true)
		requestedPages.add(curPage)
	}
	captureProviderSnapshot(dpBridge.rawProvider)

	const processPageQueue = async () => {
		if (isFetchingPage || pageQueue.length === 0) return
		const nextPage = pageQueue.shift()!
		const dp = dpBridge.rawProvider as any
		if (!dp) {
			requestedPages.delete(nextPage)
			return
		}

		const currentGen = cacheGeneration
		const versionBefore = dpBridge.stateVersion.value
		const pageBefore = pageRows.value
		const allBefore = resolveAllDataRef(dp)
		isFetchingPage = true
		let resolved = false
		try {
			const ps = effectivePageSize.value
			const pageStart = (nextPage - 1) * ps
			const pageEnd = pageStart + ps

			let resolvedRows: T[] | undefined
			if (typeof dp.resolveRangeRows === 'function') {
				resolvedRows = await dp.resolveRangeRows(pageStart, pageEnd)
			} else if (typeof dp.getWindowRows === 'function') {
				resolvedRows = await dp.getWindowRows(pageStart, pageEnd)
			} else if (typeof dp.loadRange === 'function') {
				await dp.loadRange(pageStart, pageEnd)
				if (Array.isArray(dp.rowMap)) {
					resolvedRows = dp.rowMap.slice(pageStart, pageEnd)
				}
			}

			if (currentGen !== cacheGeneration) return

			if (
				dpBridge.stateVersion.value !== versionBefore &&
				pageRows.value === pageBefore &&
				resolveAllDataRef(dp) === allBefore &&
				dpBridge.currentPage.value === lastCurrentPage
			) {
				// Providers like CTreeClientDataProvider decrypt nodes and call notify() inside resolveRangeRows without replacing pageData/allData
				lastSyncedStateVersion = dpBridge.stateVersion.value
				lastRowCount = dpBridge.rowCount.value
			}

			if (Array.isArray(resolvedRows) && resolvedRows.length > 0) {
				writeRowsToCache(resolvedRows, pageStart, false)
				resolved = true
			}
		} catch (err) {
			console.warn('[useVirtualDataset] processPageQueue error:', err)
		} finally {
			if (!resolved && currentGen === cacheGeneration) {
				requestedPages.delete(nextPage)
			}
			isFetchingPage = false
			if (pageQueue.length > 0) {
				processPageQueue()
			}
		}
	}

	const queuePage = (page: number) => {
		if (!requestedPages.has(page)) {
			requestedPages.add(page)
			pageQueue.push(page)
			processPageQueue()
		}
	}

	const ensureVisiblePagesLoaded = () => {
		if (typeof window === 'undefined' || !toValue(options.virtualScroll)) return
		const start = startIndex.value
		const end = endIndex.value

		const dp = dpBridge.rawProvider as any
		if (dp && typeof dp.ensureRangeLoaded === 'function') {
			dp.ensureRangeLoaded(start, end)
		}

		const ps = effectivePageSize.value
		if (!ps || ps <= 0) return

		const startPage = Math.floor(start / ps) + 1
		const endPage = Math.floor(Math.max(0, end - 1) / ps) + 1

		// Progressive accumulation for paginated API and sequential server scroll.
		// Server providers supporting random-access pageDataHandler skip sequential loadMore()
		// when jumping past unloaded pages, fetching only the target [startPage..endPage] window.
		const isServerRandomAccess = Boolean(dp && typeof dp.pageDataHandler === 'function')
		const loadedCount = datasetItems.value.length
		const nextSequentialPage = Math.floor(loadedCount / ps) + 1
		const isAdjacentToLoaded = startPage <= nextSequentialPage && nextSequentialPage <= endPage

		const vHeight = typeof viewportHeight.value === 'number' && viewportHeight.value > 0 ? viewportHeight.value : 500
		const rawH = resolveItemHeightOption()
		const iHeight = typeof rawH === 'number' && rawH > 0 ? rawH : 40
		const visibleEnd = Math.ceil((scrollTop.value + vHeight) / iHeight)
		const needsMore = (scrollTop.value > 0 && end > loadedCount) || (visibleEnd > loadedCount)

		if (
			dp &&
			typeof dp.loadMore === 'function' &&
			dp.batchLoad !== 'onDemand' &&
			dp.hasMore &&
			!dp.loading &&
			!dp._inFlightLoadMore &&
			needsMore &&
			(!isServerRandomAccess || isAdjacentToLoaded)
		) {
			const res = dp.loadMore()
			if (res instanceof Promise) {
				res.catch((err: any) => {
					console.warn('[useVirtualDataset] loadMore error:', err)
				})
			}
		}

		for (let p = startPage; p <= endPage; p++) {
			queuePage(p)
		}
	}

	watch([startIndex, endIndex, () => datasetItems.value.length, dpBridge.stateVersion, () => !!toValue(options.virtualScroll)], () => {
		if (typeof window === 'undefined') return
		ensureVisiblePagesLoaded()
	}, { immediate: true })

	const invalidateCache = () => {
		cacheGeneration++
		dataVersion++
		requestedPages.clear()
		pageQueue.length = 0
		const dp = dpBridge.rawProvider as any
		const curPage = dpBridge.currentPage.value || dp?.currentPage || 1
		const ps = effectivePageSize.value
		const baseIdx = curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0
		writeRowsToCache(pageRows.value, baseIdx, true)
		if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
			requestedPages.add(curPage)
		}
		captureProviderSnapshot(dp)
		if (typeof window !== 'undefined' && toValue(options.virtualScroll)) {
			ensureVisiblePagesLoaded()
		}
	}

	// Track provider data mutations (setData, update, delete, refresh, in-place changes) via stateVersion & pageRows
	watch([dpBridge.stateVersion, pageRows], () => {
		const dp = dpBridge.rawProvider as any
		const action = classifyStateChange(dp)
		if (action === 'invalidate') {
			invalidateCache()
			return
		}
		if (action === 'accumulate' || action === 'pageSwitch') {
			if (action === 'pageSwitch') {
				deliveredIndexCache.value = new Map()
				requestedPages.clear()
			}
			if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
				const curPage = dpBridge.currentPage.value || dp?.currentPage || 1
				const ps = effectivePageSize.value
				const baseIdx = curPage > 1 && ps > 0 ? (curPage - 1) * ps : 0
				writeRowsToCache(pageRows.value, baseIdx, false)
				requestedPages.add(curPage)
			}
			captureProviderSnapshot(dp)
			return
		}
		captureProviderSnapshot(dp)
	})

	// Reset cache on filter, sort, or provider updates
	watch([dpBridge.filter, dpBridge.sortList, dpBridge.filterSortVersion], () => {
		invalidateCache()
	})

	// Also reset if raw provider instance changes
	watch(() => dpBridge.rawProvider, () => {
		invalidateCache()
	})

	// 7. Projected display rows combining visible window with delivered rows cache
	const displayRows = computed<T[]>(() => {
		if (toValue(options.virtualScroll)) {
			const _ver = dpBridge.stateVersion.value
			const start = startIndex.value
			const end = endIndex.value
			const count = Math.max(0, end - start)
			if (count === 0) return []

			const rawAll = datasetItems.value
			const items = visibleItems.value
			const dp = dpBridge.rawProvider as any
			const staleState = classifyStateChange(dp) === 'invalidate'
			const cache = staleState ? null : deliveredRowsCache.value
			const indexCache = staleState ? null : deliveredIndexCache.value
			const hasRefDecrypt = dp && typeof dp.getDecryptedRow === 'function'
			const idKey = rowIdKey.value

			const result = new Array<T>(count)
			for (let i = 0; i < count; i++) {
				const absIdx = start + i
				const item = absIdx < rawAll.length ? rawAll[absIdx] : (i < items.length ? items[i] : undefined)

				if (item !== undefined && item !== null) {
					const id = (item as any)?.[idKey] ?? (item as any)?.id ?? (item as any)?._id ?? (item as any)?.__treeNode?.id
					if (
						cache !== null &&
						id !== undefined &&
						id !== null &&
						cache.has(id) &&
						deliveredRowVersions.get(id) === dataVersion
					) {
						result[i] = cache.get(id)!
						continue
					}
					if (hasRefDecrypt && typeof item === 'object') {
						const decrypted = dp.getDecryptedRow(item)
						if (decrypted) {
							result[i] = decrypted
							continue
						}
					}
					result[i] = item
					continue
				}

				if (indexCache !== null && indexCache.has(absIdx)) {
					result[i] = indexCache.get(absIdx)!
					continue
				}

				result[i] = { __encrypted: true, __skeleton: true } as unknown as T
			}
			return result
		}
		return pageRows.value
	})

	// 8. Cell encryption detector
	const isCellEncrypted = (val: any): boolean => {
		if (!val || typeof val !== 'object') return false
		if (val.__encrypted === true) return true
		const cipher = (dpBridge.rawProvider as any)?.cipherProvider
		if (cipher && typeof cipher.isEncrypted === 'function') {
			return cipher.isEncrypted(val)
		}
		return typeof isEncrypted === 'function' ? isEncrypted(val) : false
	}

	// 9. Selection bridge
	const selectedRows: Ref<any[]> = (options.selectedRows ?? ref<any[]>([])) as Ref<any[]>
	const selectAll: Ref<boolean> = (options.selectAll ?? ref<boolean>(false)) as Ref<boolean>
	const unselectedRows: Ref<any[]> = (options.unselectedRows ?? ref<any[]>([])) as Ref<any[]>
	const selectAllFilter = ref<string | null>(null)

	const effectiveSelectAllScope = computed<'page' | 'dataset'>(() => {
		if (toValue(options.virtualScroll)) {
			if (toValue(options.selectAllScope) === 'page') {
				console.warn(
					'[useVirtualDataset] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.'
				)
			}
			return 'dataset'
		}
		return toValue(options.selectAllScope) || 'page'
	})

	const getRowKey = (row: any, index: number): string | number => {
		const idKey = rowIdKey.value
		if (row && row[idKey] !== undefined && row[idKey] !== null) {
			return row[idKey]
		}
		if (row && row.id !== undefined && row.id !== null) {
			return row.id
		}
		if (row && row._id !== undefined && row._id !== null) {
			return row._id
		}
		return toValue(options.virtualScroll) ? startIndex.value + index : index
	}

	const selectedRowIds = computed<Set<any>>(() => {
		const idKey = rowIdKey.value
		const set = new Set<any>()
		for (const r of selectedRows.value || []) {
			const id = (r as any)?.[idKey] ?? (r as any)?.id ?? (r as any)?._id ?? r
			set.add(id)
			set.add(r)
		}
		return set
	})

	const unselectedRowIds = computed<Set<any>>(() => {
		const idKey = rowIdKey.value
		const set = new Set<any>()
		for (const r of unselectedRows.value || []) {
			const id = (r as any)?.[idKey] ?? (r as any)?.id ?? (r as any)?._id ?? r
			set.add(id)
			set.add(r)
		}
		return set
	})

	const isRowSelected = (row: any): boolean => {
		const idKey = rowIdKey.value
		const rowId = (row as any)?.[idKey] ?? (row as any)?.id ?? (row as any)?._id ?? row
		if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
			if (selectAllFilter.value !== null && selectAllFilter.value !== JSON.stringify(activeFilter.value)) {
				if (unselectedRowIds.value.has(rowId) || unselectedRowIds.value.has(row)) return false
				return selectedRowIds.value.has(rowId) || selectedRowIds.value.has(row)
			}
			return !unselectedRowIds.value.has(rowId) && !unselectedRowIds.value.has(row)
		}
		return selectedRowIds.value.has(rowId) || selectedRowIds.value.has(row)
	}

	const pageSelectedCount = computed<number>(() => {
		if (!datasetItems.value || datasetItems.value.length === 0) return 0
		let count = 0
		const ids = selectedRowIds.value
		const idKey = rowIdKey.value
		for (const r of datasetItems.value) {
			const id = (r as any)?.[idKey] ?? (r as any)?.id ?? (r as any)?._id ?? r
			if (ids.has(id) || ids.has(r)) count++
		}
		return count
	})

	const isAllSelected = computed<boolean>(() => {
		const total = datasetItems.value.length
		if (total === 0) return false
		if (effectiveSelectAllScope.value === 'dataset') {
			if (selectAll.value === true) {
				if (selectAllFilter.value !== null && selectAllFilter.value !== JSON.stringify(activeFilter.value)) {
					return pageSelectedCount.value === total
				}
				return unselectedRows.value.length === 0
			}
			return pageSelectedCount.value === total
		}
		return pageSelectedCount.value === total
	})

	const isIndeterminate = computed<boolean>(() => {
		const total = datasetItems.value.length
		if (total === 0) return false
		if (isAllSelected.value) return false
		if (effectiveSelectAllScope.value === 'dataset') {
			if (selectAll.value === true) {
				if (selectAllFilter.value !== null && selectAllFilter.value !== JSON.stringify(activeFilter.value)) {
					return pageSelectedCount.value > 0
				}
				return unselectedRows.value.length > 0
			}
			return pageSelectedCount.value > 0
		}
		return pageSelectedCount.value > 0 && pageSelectedCount.value < total
	})

	const handleSelectAll = () => {
		const total = datasetItems.value.length
		if (total === 0) return

		if (effectiveSelectAllScope.value === 'dataset') {
			if (isAllSelected.value) {
				selectAll.value = false
				selectAllFilter.value = null
				unselectedRows.value = []
				selectedRows.value = []
			} else {
				selectAll.value = true
				selectAllFilter.value = JSON.stringify(activeFilter.value)
				unselectedRows.value = []
				selectedRows.value = []
			}
			return
		}

		// page scope: retain selections from other pages
		const idKey = rowIdKey.value
		if (isAllSelected.value) {
			const pageIdSet = new Set(
				datasetItems.value.flatMap((r: any) =>
					getTreeBranchRows(r, dpBridge.rawProvider, datasetItems.value, idKey).map(
						(b: any) => b?.[idKey] ?? b?.id ?? b?._id ?? b
					)
				)
			)
			selectedRows.value = (selectedRows.value || []).filter((r: any) => {
				const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
				return !pageIdSet.has(id) && !pageIdSet.has(r)
			})
			unselectedRows.value = []
			selectAll.value = false
		} else {
			const existingIds = new Set(selectedRowIds.value)
			const toAdd: any[] = []
			for (const r of datasetItems.value) {
				for (const item of getTreeBranchRows(r, dpBridge.rawProvider, datasetItems.value, idKey)) {
					const id = item?.[idKey] ?? item?.id ?? item?._id ?? item
					if (!existingIds.has(id) && !existingIds.has(item)) {
						existingIds.add(id)
						toAdd.push(item)
					}
				}
			}
			selectedRows.value = [...(selectedRows.value || []), ...toAdd]
			unselectedRows.value = []
			selectAll.value = false
		}
	}

	const toggleRow = (row: any) => {
		const idKey = rowIdKey.value
		const rowId = (row as any)?.[idKey] ?? (row as any)?.id ?? (row as any)?._id ?? row
		const branchRows = getTreeBranchRows(row, dpBridge.rawProvider, datasetItems.value, idKey)
		const branchIdSet = new Set<any>([
			row,
			rowId,
			...branchRows.map((b: any) => b?.[idKey] ?? b?.id ?? b?._id ?? b)
		])

		if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
			const isCurrentlyExcluded =
				unselectedRowIds.value.has(rowId) || unselectedRowIds.value.has(row)
			if (isCurrentlyExcluded) {
				unselectedRows.value = (unselectedRows.value || []).filter((r: any) => {
					const rId = r?.[idKey] ?? r?.id ?? r?._id ?? r
					return !branchIdSet.has(rId) && !branchIdSet.has(r)
				})
			} else {
				const existing = unselectedRowIds.value
				const toAdd = branchRows.filter((b: any) => {
					const bId = b?.[idKey] ?? b?.id ?? b?._id ?? b
					return !existing.has(bId) && !existing.has(b)
				})
				unselectedRows.value = [...(unselectedRows.value || []), ...toAdd]
			}
			return
		}

		const isSelected = isRowSelected(row)
		if (isSelected) {
			for (const ancId of getTreeAncestorIds(row, dpBridge.rawProvider, datasetItems.value, idKey)) {
				branchIdSet.add(ancId)
			}
			const next = (selectedRows.value || []).filter((r: any) => {
				const rId = r?.[idKey] ?? r?.id ?? r?._id ?? r
				return !branchIdSet.has(rId) && !branchIdSet.has(r)
			})
			selectedRows.value = next
		} else {
			const existing = new Set(selectedRowIds.value)
			const toAdd: any[] = []
			for (const b of branchRows) {
				const bId = b?.[idKey] ?? b?.id ?? b?._id ?? b
				if (!existing.has(bId) && !existing.has(b)) {
					existing.add(bId)
					toAdd.push(b)
				}
			}
			selectedRows.value = [...(selectedRows.value || []), ...toAdd]
		}
	}

	// 10. Keyboard Navigation Bridge
	const focusedIndex = ref<number>(-1)
	const theadStickyOffset = options.theadStickyOffset ?? 40

	const resolveTheadOffset = (): number => {
		if (containerRef.value) {
			const thead = containerRef.value.querySelector('thead') as HTMLElement | null
			if (thead && thead.offsetHeight > 0) {
				return thead.offsetHeight
			}
		}
		return theadStickyOffset
	}

	const resolveItemH = (): number => {
		if (containerRef.value) {
			const rowEl = containerRef.value.querySelector('tbody tr, [role="row"]') as HTMLElement | null
			if (rowEl && rowEl.offsetHeight > 0) {
				return rowEl.offsetHeight
			}
		}
		const raw = resolveItemHeightOption()
		if (typeof raw === 'function') return 40
		return typeof raw === 'number' && raw > 0 ? raw : 40
	}

	const resolveVpH = (): number => {
		if (containerRef.value && containerRef.value.clientHeight > 0) {
			return containerRef.value.clientHeight
		}
		if (viewportHeight.value > 0) {
			return viewportHeight.value
		}
		const num = toValue(options.viewportHeight) ?? toValue(options.containerHeight)
		return typeof num === 'number' && num > 0 ? num : 500
	}

	const ensureVisible = (index: number) => {
		const total = datasetItems.value.length
		if (total === 0) return

		const itemH = resolveItemH()
		const vpH = resolveVpH()

		const rowTop = index * itemH
		const rowBottom = rowTop + itemH

		if (rowTop < scrollTop.value) {
			const offset = resolveTheadOffset()
			scrollToIndex(index, 'auto', index > 0 ? offset : 0)
		} else if (rowBottom > scrollTop.value + vpH) {
			const targetScroll = Math.max(0, rowBottom - vpH)
			scrollTop.value = targetScroll
			if (containerRef.value) {
				containerRef.value.scrollTop = targetScroll
			}
		}
	}

	const handleKeyDown = (e: KeyboardEvent) => {
		if (!toValue(options.virtualScroll)) return
		const total = datasetItems.value.length
		if (total === 0) return

		const itemH = resolveItemH()
		const vpH = resolveVpH()

		const firstInView = Math.floor(scrollTop.value / itemH)
		const lastInView = Math.min(total - 1, Math.floor((scrollTop.value + vpH) / itemH) - 1)

		if (e.key === 'ArrowDown') {
			e.preventDefault()
			if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
				focusedIndex.value = Math.min(total - 1, firstInView)
			} else {
				focusedIndex.value = Math.min(total - 1, focusedIndex.value + 1)
			}
			ensureVisible(focusedIndex.value)
		} else if (e.key === 'ArrowUp') {
			e.preventDefault()
			if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
				focusedIndex.value = Math.max(0, lastInView)
			} else {
				focusedIndex.value = Math.max(0, focusedIndex.value - 1)
			}
			ensureVisible(focusedIndex.value)
		} else if (e.key === 'PageDown') {
			e.preventDefault()
			const step = Math.max(1, Math.floor(vpH / itemH))
			if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
				focusedIndex.value = Math.min(total - 1, firstInView + step)
			} else {
				focusedIndex.value = Math.min(total - 1, focusedIndex.value + step)
			}
			ensureVisible(focusedIndex.value)
		} else if (e.key === 'PageUp') {
			e.preventDefault()
			const step = Math.max(1, Math.floor(vpH / itemH))
			if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
				focusedIndex.value = Math.max(0, lastInView - step)
			} else {
				focusedIndex.value = Math.max(0, focusedIndex.value - step)
			}
			ensureVisible(focusedIndex.value)
		} else if (e.key === 'Home') {
			e.preventDefault()
			focusedIndex.value = 0
			scrollToIndex(0, 'auto', 0)
		} else if (e.key === 'End') {
			e.preventDefault()
			focusedIndex.value = total - 1
			scrollToIndex(total - 1, 'auto', theadStickyOffset)
		}
	}

	return {
		// Virtual Scroll & Projection
		datasetItems,
		datatableItems: datasetItems,
		displayRows,
		visibleItems,
		startIndex,
		endIndex,
		topSpacerHeight,
		bottomSpacerHeight,
		totalHeight,
		scrollTop,
		viewportHeight,
		containerRef,
		onScroll,
		scrollToIndex,
		containerCssVars,

		// Delivered Rows Cache & Decryption
		deliveredRowsCache,
		invalidateCache,
		ensureVisiblePagesLoaded,
		isCellEncrypted,

		// Selection Bridge
		rowIdKey,
		getRowKey,
		selectedRows,
		selectAll,
		unselectedRows,
		effectiveSelectAllScope,
		selectedRowIds,
		unselectedRowIds,
		isRowSelected,
		pageSelectedCount,
		isAllSelected,
		isIndeterminate,
		handleSelectAll,
		toggleRow,

		// Keyboard Navigation Bridge
		focusedIndex,
		handleKeyDown,
		ensureVisible,

		// Provider State Bridge (from useDataProvider)
		get rawProvider() {
			return dpBridge.rawProvider
		},
		pageData: dpBridge.pageData,
		pageRows,
		rowCount: dpBridge.rowCount,
		dpRowCount: dpBridge.rowCount,
		filter: dpBridge.filter,
		dpFilter: dpBridge.filter,
		activeFilter,
		sortList: dpBridge.sortList,
		dpSortList: dpBridge.sortList,
		loading: dpBridge.loading,
		dpLoading: dpBridge.loading,
		initialLoad: dpBridge.initialLoad,
		dpInitialLoad: dpBridge.initialLoad,
		isLoading,
		error: dpBridge.error,
		dpError: dpBridge.error,
		stateVersion: dpBridge.stateVersion,
		dpStateVersion: dpBridge.stateVersion,
		filterSortVersion: dpBridge.filterSortVersion,
		dpFilterSortVersion: dpBridge.filterSortVersion,
		currentPage: dpBridge.currentPage,
		dpCurrentPage: dpBridge.currentPage,
		pageSize: dpBridge.pageSize,
		dpPageSize: dpBridge.pageSize,
		effectivePageSize,
		dpFields,
		setCurrentPage: dpBridge.setCurrentPage,
		setPageSize: dpBridge.setPageSize,
		setFilter: dpBridge.setFilter,
		setSortList: dpBridge.setSortList,
		refresh: dpBridge.refresh,
		loadPageData: dpBridge.loadPageData,
		getState: dpBridge.getState,
		setState: dpBridge.setState
	}
}
