import { isRef, unref } from 'vue'
import type { IUseDataProviderReturn } from '../useDataProvider'

export interface IVirtualProviderSnapshot {
	stateVersion: number
	pageRowsRef: any[]
	allDataRef: any
	loading: boolean
	initialLoad: boolean
	error: any
	rowCount: number
	currentPage: number
	batchGeneration: any
	loadedBatchesSize: number
	batchProgress: any
	isBatchLoading: boolean
	customChangeCount: number
}

/**
 * Type guard identifying an initialized `useDataProvider` composable return object.
 */
export function isUseDataProviderReturn<T>(val: any): val is IUseDataProviderReturn<T> {
	return (
		val !== null &&
		typeof val === 'object' &&
		'pageData' in val &&
		isRef(val.pageData) &&
		'stateVersion' in val &&
		isRef(val.stateVersion)
	)
}

/**
 * Resolves the underlying dataset array reference from a client/server/tree DataProvider.
 */
export function resolveProviderAllDataRef(dp: any): any {
	if (!dp) return undefined
	return dp.allData?.value ?? dp.allData ?? dp.rowMap?.value ?? dp.rowMap ?? dp.data
}

/**
 * Resolves the ordered item source array exposed to the virtual scroll window.
 */
export function resolveVirtualItemsArray<T>(dp: any, fallbackPageRows: T[], isVirtual: boolean): T[] {
	if (isVirtual && dp) {
		const candidates = [
			dp.rowMap,
			dp.rowMap?.value,
			dp.allVisibleRows,
			dp.allVisibleRows?.value,
			dp.allVisibleNodes,
			dp.allVisibleNodes?.value,
			dp.visibleRows,
			dp.visibleRows?.value,
			dp.filteredData?.value,
			dp.filteredData,
			dp.allData?.value,
			dp.allData,
			dp.data
		]
		for (const candidate of candidates) {
			if (Array.isArray(candidate)) return candidate
		}
	}
	return fallbackPageRows
}

/**
 * Resolves total scrollable item count for virtual window calculations.
 */
export function resolveVirtualTotalCount<T>(
	dp: any,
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
	const count = typeof rc === 'number' ? rc : unref(rc)
	if (typeof count === 'number' && (count > 0 || datasetItems.length === 0)) return count
	if (Array.isArray(dp?.rowMap)) {
		return dp.rowMap.length
	}
	return datasetItems.length
}

/**
 * Checks whether a DataProvider is currently performing incremental pagination accumulation.
 */
export function isProviderAccumulating(dp: any): boolean {
	return Boolean(
		dp &&
		(dp._applyingAccumulation ||
			dp._loadMoreInFlight ||
			dp._inFlightLoadMore ||
			dp._isAccumulating ||
			(dp._loadedThroughPage !== null && dp._loadedThroughPage !== undefined))
	)
}

/**
 * Classifies a provider state change so `useVirtualDataset` can distinguish cache-preserving
 * accumulations or page switches from full dataset invalidations.
 */
export function classifyVirtualStateChange(params: {
	dp: any
	dpBridgeStateVersion: number
	pageRowsRef: any[]
	loading: boolean
	initialLoad: boolean
	error: any
	currentPage: number
	customChangeCount: number
	isFetchingPage: boolean
	snapshot: IVirtualProviderSnapshot
}): 'none' | 'accumulate' | 'pageSwitch' | 'skip' | 'invalidate' {
	const { dp, snapshot } = params
	const stateChanged = params.dpBridgeStateVersion !== snapshot.stateVersion
	const pageChanged = params.pageRowsRef !== snapshot.pageRowsRef
	const allDataChanged = resolveProviderAllDataRef(dp) !== snapshot.allDataRef
	const customChanged = params.customChangeCount !== snapshot.customChangeCount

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
	return 'invalidate'
}

