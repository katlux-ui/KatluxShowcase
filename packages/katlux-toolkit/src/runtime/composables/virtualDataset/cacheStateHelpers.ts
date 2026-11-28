import { isRef, unref } from 'vue'
import type { IUseDataProviderReturn, IVirtualProviderSnapshot } from '@katlux/toolkit/types'

export type { IVirtualProviderSnapshot } from '@katlux/toolkit/types'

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
 * Resolves the full filtered dataset rows when all matching records are available in memory,
 * returning `undefined` when a server or partially-loaded batch provider holds only a subset.
 */
export function resolveInMemoryDatasetRows<T>(
	dp: any,
	pageRows: T[],
	deliveredRowsCache: Map<any, T>,
	rowCount: number | undefined,
	idKey: string
): T[] | undefined {
	if (!dp) return pageRows
	if (dp._isSparse || dp.isBatchLoading) return undefined
	if (typeof dp._expectedRowCount === 'number' && Array.isArray(dp.allData) && dp.allData.length < dp._expectedRowCount) {
		return undefined
	}

	// Client tree providers expose all matching visible nodes via allVisibleRows
	const treeRows = Array.isArray(dp.allVisibleRows)
		? dp.allVisibleRows
		: (Array.isArray(dp.allVisibleRows?.value) ? dp.allVisibleRows.value : null)
	if (treeRows) {
		return treeRows
	}

	// Client flat providers keep the full filtered dataset in filteredData (or _rowMap when sorted)
	const hasFilteredArray = Array.isArray(dp.filteredData) || Array.isArray(dp.filteredData?.value)
	if (hasFilteredArray) {
		const rawRows: T[] = (Array.isArray(dp.sortList) && dp.sortList.length > 0 && Array.isArray(dp._rowMap))
			? dp._rowMap
			: (Array.isArray(dp.filteredData) ? dp.filteredData : dp.filteredData.value)
		if (dp.isEncryptionEnabled && typeof dp.getDecryptedRow === 'function') {
			return rawRows.map((row: any) => {
				const dec = dp.getDecryptedRow(row)
				if (dec) return dec
				const key = row?.[idKey] ?? row?.id ?? row?._id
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
		return dp.unpaginatedData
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
		return dp.allData
	}
	if (Array.isArray(dp.data) && (typeof rowCount !== 'number' || rowCount <= dp.data.length)) {
		return dp.data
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

