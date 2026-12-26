import { isRef, type Ref } from 'vue'
import type {
	IDataProviderInternalFields,
	IDataProviderLike,
	IUseDataProviderReturn,
	IVirtualEncryptionCachePolicy,
	IVirtualProviderSnapshot
} from '@katlux/toolkit/types'

export type { IVirtualEncryptionCachePolicy, IVirtualProviderSnapshot } from '@katlux/toolkit/types'

export const DEFAULT_VIRTUAL_DECRYPTED_CACHE_SIZE = 5000

/**
 * Resolves the encryption caching policy for a bound DataProvider.
 *
 * - Non-encrypted providers: `isEncrypted: false`, `evictOffscreen: false`, `maxCacheSize: null`.
 * - Encrypted providers with `decryptedCache !== true` (zero-trust default): `evictOffscreen: true`.
 * - Encrypted providers with `decryptedCache === true`: `evictOffscreen: false`, bounded LRU `maxCacheSize`
 *   aligned with `encryption.maxDecryptedCacheSize` (default `5000`).
 */
export function resolveVirtualEncryptionCachePolicy(
	dp: IDataProviderLike | null | undefined
): IVirtualEncryptionCachePolicy {
	const enc = dp?.encryption
	const isEncrypted = Boolean(enc?.enabled || dp?.isEncryptionEnabled)
	if (!isEncrypted) {
		return {
			isEncrypted: false,
			evictOffscreen: false,
			maxCacheSize: null
		}
	}
	if (enc?.decryptedCache === true) {
		const configured = enc.maxDecryptedCacheSize
		const maxCacheSize =
			typeof configured === 'number' && Number.isFinite(configured) && configured >= 1
				? Math.floor(configured)
				: DEFAULT_VIRTUAL_DECRYPTED_CACHE_SIZE
		return {
			isEncrypted: true,
			evictOffscreen: false,
			maxCacheSize
		}
	}
	return {
		isEncrypted: true,
		evictOffscreen: true,
		maxCacheSize: null
	}
}

export function unwrapRefLike<V>(val: V | Ref<V> | { value?: V } | undefined): V | undefined {
	if (val === undefined || val === null) return undefined
	if (isRef(val)) return val.value
	if (typeof val === 'object' && 'value' in val) return (val as { value?: V }).value
	return val as V
}

/**
 * Type guard identifying an initialized `useDataProvider` composable return object.
 */
export function isUseDataProviderReturn<T>(val: unknown): val is IUseDataProviderReturn<T> {
	if (val === null || typeof val !== 'object') return false
	const candidate = val as { pageData?: unknown; stateVersion?: unknown }
	return (
		'pageData' in candidate &&
		isRef(candidate.pageData) &&
		'stateVersion' in candidate &&
		isRef(candidate.stateVersion)
	)
}

/**
 * Resolves the underlying dataset array reference from a client/server/tree DataProvider.
 */
export function resolveProviderAllDataRef(
	dp: IDataProviderLike | null | undefined
): unknown {
	if (!dp) return undefined
	return unwrapRefLike(dp.allData) ?? unwrapRefLike(dp.rowMap) ?? dp.data
}

/**
 * Resolves the ordered item source array exposed to the virtual scroll window.
 */
export function resolveVirtualItemsArray<T>(
	dp: IDataProviderLike | null | undefined,
	fallbackPageRows: T[],
	isVirtual: boolean
): T[] {
	if (isVirtual && dp) {
		const candidates: unknown[] = [
			dp.rowMap,
			unwrapRefLike(dp.rowMap),
			dp.allVisibleRows,
			unwrapRefLike(dp.allVisibleRows),
			dp.allVisibleNodes,
			unwrapRefLike(dp.allVisibleNodes),
			dp.visibleRows,
			unwrapRefLike(dp.visibleRows),
			unwrapRefLike(dp.filteredData),
			dp.filteredData,
			unwrapRefLike(dp.allData),
			dp.allData,
			dp.data
		]
		for (const candidate of candidates) {
			if (Array.isArray(candidate)) return candidate as T[]
		}
	}
	return fallbackPageRows
}

/**
 * Resolves total scrollable item count for virtual window calculations.
 */
export function resolveVirtualTotalCount<T>(
	dp: IDataProviderLike | null | undefined,
	bridgeRowCount: number | undefined,
	datasetItems: T[],
	pageRowsLength: number,
	isVirtual: boolean
): number {
	if (!isVirtual) return pageRowsLength
	if (dp?.paginateBy === 'root' && Array.isArray(dp.allVisibleRows)) {
		return dp.allVisibleRows.length
	}
	const rc = bridgeRowCount ?? dp?.rowCount
	const count = typeof rc === 'number' ? rc : unwrapRefLike(rc)
	if (typeof count === 'number' && (count > 0 || datasetItems.length === 0)) return count
	if (Array.isArray(dp?.rowMap)) {
		return dp.rowMap.length
	}
	return datasetItems.length
}

/**
 * Resolves the full filtered dataset rows when all matching records are available in memory,
 * returning `undefined` when a server or partially-loaded batch provider holds only a subset.
 */
export function resolveInMemoryDatasetRows<T>(
	dp: IDataProviderLike | null | undefined,
	pageRows: T[],
	deliveredRowsCache: Map<unknown, T>,
	rowCount: number | undefined,
	idKey: string
): T[] | undefined {
	if (!dp) return pageRows
	const internal = dp as IDataProviderLike & IDataProviderInternalFields
	if (internal._isSparse || dp.isBatchLoading) return undefined
	if (typeof internal._expectedRowCount === 'number' && Array.isArray(dp.allData) && dp.allData.length < internal._expectedRowCount) {
		return undefined
	}

	// Client tree providers expose all matching visible nodes via allVisibleRows
	const unwrappedAllVisible = unwrapRefLike(dp.allVisibleRows)
	const treeRows = Array.isArray(dp.allVisibleRows)
		? dp.allVisibleRows
		: (Array.isArray(unwrappedAllVisible) ? unwrappedAllVisible : null)
	if (treeRows) {
		return treeRows as T[]
	}

	// Client flat providers keep the full filtered dataset in filteredData (or _rowMap when sorted)
	const unwrappedFiltered = unwrapRefLike(dp.filteredData)
	const hasFilteredArray = Array.isArray(dp.filteredData) || Array.isArray(unwrappedFiltered)
	if (hasFilteredArray) {
		const sortList = unwrapRefLike(dp.sortList)
		const rawRows: T[] = (Array.isArray(sortList) && sortList.length > 0 && Array.isArray(internal._rowMap))
			? (internal._rowMap as T[])
			: (Array.isArray(dp.filteredData) ? (dp.filteredData as T[]) : (unwrappedFiltered as T[]))
		if (dp.isEncryptionEnabled && typeof dp.getDecryptedRow === 'function') {
			return rawRows.map((row: T) => {
				const dec = dp.getDecryptedRow!(row) as T | undefined
				if (dec) return dec
				const rowRecord = row && typeof row === 'object' ? (row as Record<string, unknown>) : undefined
				const key = rowRecord?.[idKey] ?? rowRecord?.id ?? rowRecord?._id
				if (key !== undefined && key !== null && deliveredRowsCache.has(key)) {
					return deliveredRowsCache.get(key)!
				}
				return row
			})
		}
		return rawRows
	}

	// Server providers only hold the full dataset if unpaginatedData is cached or all rows were fetched
	if (Array.isArray(dp.unpaginatedData)) {
		return dp.unpaginatedData as T[]
	}
	if (typeof dp.fetchAll === 'function') {
		if (typeof rowCount === 'number') {
			if (rowCount === 0) return []
			if (pageRows.length >= rowCount) return pageRows
			if (deliveredRowsCache.size >= rowCount) return Array.from(deliveredRowsCache.values())
		}
		return undefined
	}

	// Plain / custom providers
	if (Array.isArray(dp.allData) && (typeof rowCount !== 'number' || rowCount <= dp.allData.length)) {
		return dp.allData as T[]
	}
	if (Array.isArray(dp.data) && (typeof rowCount !== 'number' || rowCount <= dp.data.length)) {
		return dp.data as T[]
	}
	if (typeof rowCount === 'number' && pageRows.length >= rowCount) {
		return pageRows
	}
	return undefined
}

/**
 * Classifies a provider state change so `useVirtualDataset` can distinguish cache-preserving
 * page switches from full dataset invalidations.
 */
export function classifyVirtualStateChange(params: {
	dp: IDataProviderLike | null | undefined
	dpBridgeStateVersion: number
	pageRowsRef: unknown[]
	loading: boolean
	initialLoad: boolean
	error: unknown
	currentPage: number
	customChangeCount: number
	isFetchingPage: boolean
	snapshot: IVirtualProviderSnapshot
}): 'none' | 'pageSwitch' | 'skip' | 'invalidate' {
	const { dp, snapshot } = params
	if (dp !== snapshot.provider) {
		return 'invalidate'
	}
	const stateChanged = params.dpBridgeStateVersion !== snapshot.stateVersion
	const pageChanged = params.pageRowsRef !== snapshot.pageRowsRef
	const allDataChanged = resolveProviderAllDataRef(dp) !== snapshot.allDataRef
	const customChanged = params.customChangeCount !== snapshot.customChangeCount

	if (!stateChanged && !pageChanged && !allDataChanged && !customChanged) {
		return 'none'
	}

	const internal = dp as (IDataProviderLike & IDataProviderInternalFields) | null | undefined
	const batchGenNow = internal?._batchGeneration
	const loadedBatchesSizeNow = dp?.loadedBatches instanceof Set ? dp.loadedBatches.size : 0
	const isIncrementalBatchAppend = Boolean(
		dp &&
		dp.batchLoad === 'onDemand' &&
		dp.loadedBatches instanceof Set &&
		batchGenNow === snapshot.batchGeneration &&
		loadedBatchesSizeNow > snapshot.loadedBatchesSize
	)
	if (isIncrementalBatchAppend && !customChanged) {
		return 'skip'
	}

	if (params.currentPage !== snapshot.currentPage && !allDataChanged && !customChanged) {
		return 'pageSwitch'
	}
	if (pageChanged || allDataChanged || customChanged) {
		return 'invalidate'
	}

	const loadingChanged =
		params.loading !== snapshot.loading ||
		params.initialLoad !== snapshot.initialLoad ||
		params.error !== snapshot.error ||
		dp?.batchProgress !== snapshot.batchProgress ||
		Boolean(dp?.isBatchLoading) !== snapshot.isBatchLoading

	if (loadingChanged || params.isFetchingPage) {
		return 'skip'
	}
	const currentRowCount = unwrapRefLike(dp?.rowCount)
	if (typeof currentRowCount === 'number' && currentRowCount !== snapshot.rowCount) {
		return 'invalidate'
	}
	return 'skip'
}

/**
 * Formats an unknown dataset/window fetch error into a displayable message with i18n fallback.
 */
export function formatVirtualErrorMessage(err: unknown, fallback: string): string {
	if (err instanceof Error && err.message.trim().length > 0) {
		return err.message
	}
	if (typeof err === 'string' && err.trim().length > 0) {
		return err
	}
	if (err && typeof err === 'object' && 'message' in err) {
		const msg = (err as { message?: unknown }).message
		if (typeof msg === 'string' && msg.trim().length > 0) {
			return msg
		}
	}
	return fallback
}

/**
 * Derives the 1-based page number corresponding to the top-most visible item in a virtual viewport.
 */
export function deriveVirtualCurrentPage<T>(params: {
	scrollTop: number
	totalCount: number
	pageSize: number
	itemHeight: number | ((item: T, index: number) => number) | undefined
	getItem?: (index: number) => T | undefined
	columns?: number
}): number {
	const { scrollTop, totalCount, pageSize, itemHeight, getItem, columns } = params
	if (totalCount <= 0 || pageSize <= 0 || scrollTop <= 0) {
		return 1
	}

	const colCount = typeof columns === 'number' && Number.isFinite(columns) && columns > 1 ? Math.floor(columns) : 1
	let firstVisibleIndex = 0

	if (typeof itemHeight === 'function' && colCount <= 1) {
		let acc = 0
		for (let i = 0; i < totalCount; i++) {
			const rawH = itemHeight(getItem?.(i) as T, i)
			const h = typeof rawH === 'number' && Number.isFinite(rawH) && rawH > 0 ? rawH : 40
			acc += h
			if (acc > scrollTop) {
				firstVisibleIndex = i
				break
			}
			firstVisibleIndex = i
		}
	} else {
		const h = typeof itemHeight === 'number' && Number.isFinite(itemHeight) && itemHeight > 0 ? itemHeight : 40
		const firstRow = Math.max(0, Math.floor(scrollTop / h))
		firstVisibleIndex = Math.min(totalCount - 1, firstRow * colCount)
	}

	return Math.floor(firstVisibleIndex / pageSize) + 1
}

/**
 * Resolves clamped page number and target item index when seeking a virtual viewport by page.
 */
export function resolveVirtualSeekTarget(
	page: number,
	pageSize: number,
	totalCount: number
): { clampedPage: number; targetIndex: number } {
	const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1
	const safeSize = Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10
	const maxPage = totalCount > 0 ? Math.max(1, Math.ceil(totalCount / safeSize)) : safePage
	const clampedPage = Math.min(safePage, maxPage)
	return {
		clampedPage,
		targetIndex: (clampedPage - 1) * safeSize
	}
}

