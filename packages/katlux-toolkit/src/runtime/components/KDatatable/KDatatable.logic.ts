import { ref, computed, watch, unref, isRef, toValue, toRaw, type Ref } from 'vue'
import type { IDataFilter, IDataSort, TDataRow } from '@katlux/providers'
import type { IKDatatableLogicOptions, KDatatableProps, KDatatableEmits } from '@katlux/toolkit/types'
import {
	useVirtualDataset,
	deriveVirtualCurrentPage,
	resolveVirtualSeekTarget
} from '../../composables/useVirtualDataset'
import { resolveElement } from '../../utils/dom'

export type { KDatatableProps, KDatatableEmits, IKDatatableLogicOptions } from '@katlux/toolkit/types'

export const KDatatableDefaultProps = {
	visibleFields: null,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
	virtualScroll: false,
	itemHeight: undefined,
	viewportHeight: 500,
	buffer: 5,
}

export function areRowArraysEqual(a: TDataRow[] | undefined, b: TDataRow[] | undefined): boolean {
	if (a === b) return true
	if (!a || !b || a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) {
		if (toRaw(a[i]) !== toRaw(b[i])) return false
	}
	return true
}

export function useKDatatableLogic(
	props: KDatatableProps,
	emit?: KDatatableEmits,
	options?: IKDatatableLogicOptions
) {
	const selectedRows: Ref<TDataRow[]> = isRef(props.selectedRows)
		? (props.selectedRows as Ref<TDataRow[]>)
		: ref(props.selectedRows !== undefined ? props.selectedRows : [])
	const selectAll: Ref<boolean> = isRef(props.selectAll)
		? (props.selectAll as Ref<boolean>)
		: ref(props.selectAll !== undefined ? props.selectAll : false)

	const rawScope = unref(props.selectAllScope)
	const effectiveInitialScope: 'page' | 'dataset' = props.virtualScroll
		? (() => {
			if (rawScope === 'page') {
				console.warn('[KDatatable] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
			}
			return 'dataset' as const
		})()
		: (rawScope || 'page')

	const selectAllScope: Ref<'page' | 'dataset'> = isRef(props.selectAllScope)
		? (props.selectAllScope as Ref<'page' | 'dataset'>)
		: ref(effectiveInitialScope)

	if (props.virtualScroll && selectAllScope.value === 'page') {
		selectAllScope.value = 'dataset'
	}

	const unselectedRows: Ref<TDataRow[]> = isRef(props.unselectedRows)
		? (props.unselectedRows as Ref<TDataRow[]>)
		: ref(props.unselectedRows !== undefined ? props.unselectedRows : [])

	const resolvedItemHeight = computed<number | ((row: TDataRow, index: number) => number)>(() => {
		return props.itemHeight ?? toValue(options?.defaultItemHeight) ?? 40
	})

	const virtualDataset = useVirtualDataset<TDataRow>({
		dataProvider: () => props.dataProvider,
		virtualScroll: computed(() => Boolean(props.virtualScroll)),
		itemHeight: resolvedItemHeight,
		viewportHeight: computed(() => props.viewportHeight || 500),
		buffer: computed(() => props.buffer ?? 5),
		pageSize: computed(() => props.pageSize),
		selectedRows,
		selectAll,
		unselectedRows,
		selectAllScope,
		onTreeSelectionSync: (changes) => {
			if (changes.selectedRows !== undefined) {
				emit?.('update:selectedRows', changes.selectedRows)
			}
			if (changes.unselectedRows !== undefined) {
				emit?.('update:unselectedRows', changes.unselectedRows)
			}
		}
	})

	const virtualCurrentPage = computed<number>(() => {
		return deriveVirtualCurrentPage({
			scrollTop: virtualDataset.scrollTop.value,
			totalCount: virtualDataset.virtualTotalCount.value,
			pageSize: virtualDataset.effectivePageSize.value,
			itemHeight: resolvedItemHeight.value,
			getItem: (idx) => virtualDataset.datasetItems.value[idx]
		})
	})

	const currentPage = computed<number>(() => {
		return props.virtualScroll ? virtualCurrentPage.value : virtualDataset.currentPage.value
	})

	let pendingInitialVirtualPage: number | null = null

	const seekVirtualPage = (page: number): number | null => {
		if (!Number.isFinite(page) || page < 1) return null
		const ps = virtualDataset.effectivePageSize.value
		if (ps <= 0) return null
		const target = resolveVirtualSeekTarget(page, ps, virtualDataset.virtualTotalCount.value)
		virtualDataset.scrollToIndex(target.targetIndex)
		return target.clampedPage
	}

	watch(virtualDataset.virtualTotalCount, (total) => {
		if (props.virtualScroll && total > 0 && pendingInitialVirtualPage !== null) {
			const pageToSeek = pendingInitialVirtualPage
			pendingInitialVirtualPage = null
			seekVirtualPage(pageToSeek)
		}
	})

	const resetSelectionOnFilterChange = () => {
		const hadSelection = selectAll.value || selectedRows.value.length > 0 || unselectedRows.value.length > 0
		if (!hadSelection) return
		if (selectAll.value) {
			selectAll.value = false
			emit?.('update:selectAll', false)
		}
		if (selectedRows.value.length > 0) {
			selectedRows.value = []
			emit?.('update:selectedRows', [])
		}
		if (unselectedRows.value.length > 0) {
			unselectedRows.value = []
			emit?.('update:unselectedRows', [])
		}
	}

	// Silent prop synchronization: external prop updates sync state without re-emitting
	let lastSyncedDpPage = virtualDataset.currentPage.value
	watch(() => props.currentPage, (val) => {
		if (val === undefined) return
		if (props.virtualScroll) {
			if (virtualDataset.virtualTotalCount.value === 0 && val > 1) {
				pendingInitialVirtualPage = val
			} else {
				pendingInitialVirtualPage = null
				if (val !== virtualCurrentPage.value) {
					seekVirtualPage(val)
				}
			}
			return
		}
		if (val !== virtualDataset.currentPage.value) {
			lastSyncedDpPage = val
			virtualDataset.setCurrentPage(val)
		}
	}, { immediate: true })

	let lastSyncedDpPageSize = virtualDataset.pageSize.value
	watch(() => props.pageSize, (val) => {
		if (val !== undefined) {
			lastSyncedDpPageSize = val
		}
	}, { immediate: true, flush: 'sync' })

	let lastSyncedSortJson = JSON.stringify(virtualDataset.sortList.value)
	watch(() => props.sortList, (val) => {
		if (val === undefined) return
		const nextJson = JSON.stringify(val)
		if (nextJson !== JSON.stringify(virtualDataset.sortList.value)) {
			lastSyncedSortJson = nextJson
			virtualDataset.setSortList(val)
		}
	}, { deep: true })

	let lastSyncedFilterJson = JSON.stringify(virtualDataset.filter.value)
	watch(() => props.filter, (val) => {
		if (val === undefined) return
		const nextJson = JSON.stringify(val)
		if (nextJson !== JSON.stringify(virtualDataset.filter.value)) {
			lastSyncedFilterJson = nextJson
			resetSelectionOnFilterChange()
			virtualDataset.setFilter(val)
		}
	}, { deep: true })

	if (!isRef(props.selectedRows)) {
		watch(() => props.selectedRows, (val) => {
			if (val !== undefined && !areRowArraysEqual(val, selectedRows.value)) {
				selectedRows.value = val
			}
		})
	}

	if (!isRef(props.selectAll)) {
		watch(() => props.selectAll, (val) => {
			if (val !== undefined && val !== selectAll.value) {
				selectAll.value = val
			}
		})
	}

	if (!isRef(props.selectAllScope)) {
		watch(() => props.selectAllScope, (val) => {
			if (val !== undefined) {
				if (props.virtualScroll && val === 'page') {
					console.warn('[KDatatable] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
					selectAllScope.value = 'dataset'
				} else if (val !== selectAllScope.value) {
					selectAllScope.value = val
				}
			}
		})
	}

	if (!isRef(props.unselectedRows)) {
		watch(() => props.unselectedRows, (val) => {
			if (val !== undefined && !areRowArraysEqual(val, unselectedRows.value)) {
				unselectedRows.value = val
			}
		})
	}

	// External provider mutations emit updates once
	watch(virtualDataset.currentPage, (newVal) => {
		if (props.virtualScroll) return
		if (newVal === lastSyncedDpPage) return
		lastSyncedDpPage = newVal
		emit?.('update:currentPage', newVal)
	})

	watch(virtualDataset.pageSize, (newVal) => {
		if (newVal === lastSyncedDpPageSize) return
		lastSyncedDpPageSize = newVal
		emit?.('update:pageSize', newVal)
	})

	watch(virtualDataset.sortList, (newVal) => {
		const nextJson = JSON.stringify(newVal)
		if (nextJson === lastSyncedSortJson) return
		lastSyncedSortJson = nextJson
		emit?.('update:sortList', newVal)
	}, { deep: true })

	watch(virtualDataset.filter, (newVal) => {
		const nextJson = JSON.stringify(newVal)
		if (nextJson === lastSyncedFilterJson) return
		lastSyncedFilterJson = nextJson
		resetSelectionOnFilterChange()
		emit?.('update:filter', newVal)
	}, { deep: true })

	// Command-driven single-emit handlers
	const setCurrentPage = (page: number) => {
		if (!Number.isFinite(page) || page < 1) return
		const normalized = Math.floor(page)
		if (props.virtualScroll) {
			pendingInitialVirtualPage = null
			const prevPage = virtualCurrentPage.value
			const clampedPage = seekVirtualPage(normalized)
			if (clampedPage !== null && clampedPage !== prevPage) {
				emit?.('update:currentPage', clampedPage)
			}
			return
		}
		if (normalized === virtualDataset.currentPage.value) return
		lastSyncedDpPage = normalized
		virtualDataset.setCurrentPage(normalized)
		emit?.('update:currentPage', normalized)
	}

	const setPageSize = (size: number) => {
		if (!Number.isFinite(size) || size < 0) return
		if (size === virtualDataset.pageSize.value) return
		lastSyncedDpPageSize = size
		virtualDataset.setPageSize(size)
		emit?.('update:pageSize', size)
	}

	const continueLoading = () => {
		if (props.virtualScroll) return
		virtualDataset.setCurrentPage(currentPage.value)
	}

	const setSortList = (sortList: IDataSort[], immediate?: boolean) => {
		return virtualDataset.setSortList(sortList, immediate)
	}

	const setFilter = (filter: IDataFilter | null, immediate?: boolean) => {
		return virtualDataset.setFilter(filter, immediate)
	}

	const emitSelectionDiff = (
		prevSelectAll: boolean,
		prevSelected: TDataRow[],
		prevUnselected: TDataRow[]
	) => {
		if (selectAll.value !== prevSelectAll) {
			emit?.('update:selectAll', selectAll.value)
		}
		if (!areRowArraysEqual(selectedRows.value, prevSelected)) {
			emit?.('update:selectedRows', selectedRows.value)
		}
		if (!areRowArraysEqual(unselectedRows.value, prevUnselected)) {
			emit?.('update:unselectedRows', unselectedRows.value)
		}
	}

	const handleSelectAll = () => {
		const prevSelectAll = selectAll.value
		const prevSelected = selectedRows.value
		const prevUnselected = unselectedRows.value
		virtualDataset.handleSelectAll()
		emitSelectionDiff(prevSelectAll, prevSelected, prevUnselected)
	}

	const toggleRow = (row: TDataRow | object | string | number) => {
		const prevSelectAll = selectAll.value
		const prevSelected = selectedRows.value
		const prevUnselected = unselectedRows.value
		virtualDataset.toggleRow(row)
		emitSelectionDiff(prevSelectAll, prevSelected, prevUnselected)
	}

	const setSelectedRows = (val: TDataRow[]) => {
		const normalized = val || []
		if (areRowArraysEqual(normalized, selectedRows.value)) return
		selectedRows.value = normalized
		emit?.('update:selectedRows', normalized)
	}

	const setSelectAll = (val: boolean) => {
		if (val === selectAll.value) return
		selectAll.value = val
		emit?.('update:selectAll', val)
	}

	const setUnselectedRows = (val: TDataRow[]) => {
		const normalized = val || []
		if (areRowArraysEqual(normalized, unselectedRows.value)) return
		unselectedRows.value = normalized
		emit?.('update:unselectedRows', normalized)
	}

	const setSelectAllScope = (val: 'page' | 'dataset') => {
		const resolved = props.virtualScroll && val === 'page'
			? (() => {
				console.warn('[KDatatable] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
				return 'dataset' as const
			})()
			: val
		if (resolved === selectAllScope.value) return
		selectAllScope.value = resolved
		emit?.('update:selectAllScope', resolved)
	}

	const bindContainerRef = (el: unknown) => {
		virtualDataset.containerRef.value = (resolveElement(el) ?? el) as HTMLElement | null
	}

	const onScroll = (e: Event | UIEvent) => {
		pendingInitialVirtualPage = null
		virtualDataset.onScroll(e)
	}

	const handleKeyDown = (e: KeyboardEvent) => {
		pendingInitialVirtualPage = null
		virtualDataset.handleKeyDown(e)
	}

	return {
		selectedRows,
		selectAll,
		selectAllScope,
		unselectedRows,
		currentPage,
		pageSize: virtualDataset.pageSize,
		effectivePageSize: virtualDataset.effectivePageSize,
		sortList: virtualDataset.sortList,
		filter: virtualDataset.filter,
		setCurrentPage,
		setPageSize,
		setSortList,
		setFilter,
		setSelectedRows,
		setSelectAll,
		setUnselectedRows,
		setSelectAllScope,
		getRowKey: virtualDataset.getRowKey,
		rowIdKey: virtualDataset.rowIdKey,
		pageData: virtualDataset.pageRows,
		datatableItems: virtualDataset.datasetItems,
		inMemoryDatasetRows: virtualDataset.inMemoryDatasetRows,
		displayRows: virtualDataset.displayRows,
		startIndex: virtualDataset.startIndex,
		topSpacerHeight: virtualDataset.topSpacerHeight,
		bottomSpacerHeight: virtualDataset.bottomSpacerHeight,
		containerCssVars: virtualDataset.containerCssVars,
		isRowSelected: virtualDataset.isRowSelected,
		isRowIndeterminate: virtualDataset.isRowIndeterminate,
		isAllSelected: virtualDataset.isAllSelected,
		isIndeterminate: virtualDataset.isIndeterminate,
		handleSelectAll,
		toggleRow,
		focusedIndex: virtualDataset.focusedIndex,
		handleKeyDown,
		bindContainerRef,
		onScroll,
		scrollToIndex: virtualDataset.scrollToIndex,
		isLoading: virtualDataset.isLoading,
		error: virtualDataset.error,
		retry: virtualDataset.retry,
		dpRowCount: virtualDataset.dpRowCount,
		dpRowCountMeta: virtualDataset.dpRowCountMeta,
		isRowCountApproximate: virtualDataset.isRowCountApproximate,
		dpFilter: virtualDataset.dpFilter,
		dpFields: virtualDataset.dpFields,
		activeFilter: virtualDataset.activeFilter,
		isCellEncrypted: virtualDataset.isCellEncrypted,
		deliveredRowsCache: virtualDataset.deliveredRowsCache,
		resolvedItemHeight,
		continueLoading
	}
}
