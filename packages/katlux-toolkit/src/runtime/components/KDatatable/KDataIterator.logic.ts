import { ref, watch, computed, unref, isRef, type Ref } from 'vue'
import type { IDataFilter, TDataRow } from '@katlux/providers'
import type { KDataIteratorLayout, KDataIteratorProps, KDataIteratorEmits } from '../../../../types'
import {
	useVirtualDataset,
	deriveVirtualCurrentPage,
	resolveVirtualSeekTarget
} from '../../composables/useVirtualDataset'
import { resolveElement } from '../../utils/dom'
import { areRowArraysEqual } from './KDatatable.logic'

export type { KDataIteratorLayout, KDataIteratorProps, KDataIteratorEmits } from '../../../../types'

export function normalizeIteratorColumns(value: number | string | undefined, fallback = 3): number {
	const parsed = Number(value)
	if (!Number.isFinite(parsed) || parsed < 1) {
		return fallback
	}
	return Math.floor(parsed)
}

export const KDataIteratorDefaultProps = {
	visibleFields: null,
	loading: false,
	search: '',
	pageSize: undefined,
	itemsPerPage: undefined,
	currentPage: undefined,
	page: undefined,
	virtualScroll: false,
	itemHeight: 60,
	gap: 10,
	viewportHeight: 500,
	buffer: 5,
	layout: 'list' as KDataIteratorLayout,
	columns: 3,
	showLayoutToggle: false
}

export function useKDataIteratorLogic(props: KDataIteratorProps, emit?: KDataIteratorEmits) {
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
				console.warn('[KDataIterator] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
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

	const activeLayout = ref<KDataIteratorLayout>(props.layout === 'grid' ? 'grid' : 'list')
	const activeColumns = ref<number>(normalizeIteratorColumns(props.columns, 3))
	const isGridLayout = computed(() => activeLayout.value === 'grid')
	const effectiveGap = computed<number>(() => props.gap ?? 10)

	const rootCssVars = computed<Record<string, string>>(() => ({
		'--k-data-iterator-gap': `${effectiveGap.value}px`,
		'--k-data-iterator-columns': String(activeColumns.value)
	}))

	// Pitch height includes gap between items
	const effectivePitchHeight = computed<number | ((item: TDataRow, index: number) => number)>(() => {
		const gap = effectiveGap.value
		if (typeof props.itemHeight === 'function') {
			const fn = props.itemHeight
			return (item: TDataRow, index: number) => fn(item, index) + gap
		}
		const base = typeof props.itemHeight === 'number' && props.itemHeight > 0 ? props.itemHeight : 60
		return base + gap
	})

	const virtualColumns = computed<number>(() => (isGridLayout.value ? activeColumns.value : 1))
	const effectivePageSizeProp = computed<number | undefined>(() => props.pageSize ?? props.itemsPerPage)
	const effectiveCurrentPageProp = computed<number | undefined>(() => props.currentPage ?? props.page)

	const virtualDataset = useVirtualDataset<TDataRow>({
		dataProvider: () => props.dataProvider,
		virtualScroll: computed(() => Boolean(props.virtualScroll)),
		itemHeight: effectivePitchHeight,
		viewportHeight: computed(() => props.viewportHeight || 500),
		buffer: computed(() => props.buffer ?? 5),
		pageSize: effectivePageSizeProp,
		columns: virtualColumns,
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
			itemHeight: effectivePitchHeight.value,
			getItem: (idx) => virtualDataset.datasetItems.value[idx],
			columns: virtualColumns.value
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
	let lastSyncedDpPageSize = virtualDataset.pageSize.value
	watch(effectivePageSizeProp, (val) => {
		if (val !== undefined) {
			lastSyncedDpPageSize = val
			if (val !== virtualDataset.pageSize.value) {
				virtualDataset.setPageSize(val)
			}
		}
	}, { immediate: true, flush: 'sync' })

	let lastSyncedDpPage = virtualDataset.currentPage.value
	watch(effectiveCurrentPageProp, (val) => {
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

	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			emit?.('update:search', newVal)
		}
	})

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
					console.warn('[KDataIterator] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
					selectAllScope.value = 'dataset'
				} else if (val !== selectAllScope.value) {
					selectAllScope.value = val
				}
			}
		})
	}

	watch(() => props.virtualScroll, (isVirtual) => {
		if (isVirtual && selectAllScope.value === 'page') {
			console.warn('[KDataIterator] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
			selectAllScope.value = 'dataset'
		}
	})

	if (!isRef(props.unselectedRows)) {
		watch(() => props.unselectedRows, (val) => {
			if (val !== undefined && !areRowArraysEqual(val, unselectedRows.value)) {
				unselectedRows.value = val
			}
		})
	}

	watch(() => props.layout, (val) => {
		if (val === 'grid' || val === 'list') {
			activeLayout.value = val
		}
	})

	watch(() => props.columns, (val) => {
		if (val !== undefined) {
			activeColumns.value = normalizeIteratorColumns(val, 3)
		}
	})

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
				console.warn('[KDataIterator] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
				return 'dataset' as const
			})()
			: val
		if (resolved === selectAllScope.value) return
		selectAllScope.value = resolved
		emit?.('update:selectAllScope', resolved)
	}

	const setLayout = (nextLayout: KDataIteratorLayout) => {
		const normalized: KDataIteratorLayout = nextLayout === 'grid' ? 'grid' : 'list'
		if (normalized === activeLayout.value) return
		activeLayout.value = normalized
		emit?.('update:layout', normalized)
	}

	const setColumns = (nextColumns: number | string) => {
		const normalized = normalizeIteratorColumns(nextColumns, 3)
		activeColumns.value = normalized
		emit?.('update:columns', normalized)
	}

	const bindContainerRef = (el: unknown) => {
		virtualDataset.containerRef.value = (resolveElement(el) ?? el) as HTMLElement | null
	}

	const onScroll = (e: Event | UIEvent) => {
		pendingInitialVirtualPage = null
		virtualDataset.onScroll(e)
	}

	const stepVirtualScroll = (direction: 1 | -1) => {
		const el = virtualDataset.containerRef.value
		if (!el) return
		const gap = effectiveGap.value
		const base = typeof props.itemHeight === 'number' && props.itemHeight > 0 ? props.itemHeight : 60
		const step = base + gap
		const nextScrollTop = Math.max(0, el.scrollTop + direction * step)
		el.scrollTop = nextScrollTop
		virtualDataset.scrollTop.value = nextScrollTop
	}

	const onKeyDownDown = () => stepVirtualScroll(1)
	const onKeyDownUp = () => stepVirtualScroll(-1)

	const isLoading = computed<boolean>(() => Boolean(props.loading || virtualDataset.isLoading.value))

	const continueLoading = () => {
		if (props.virtualScroll) return
		virtualDataset.setCurrentPage(currentPage.value)
	}

	return {
		selectedRows,
		selectAll,
		selectAllScope,
		unselectedRows,
		activeLayout,
		activeColumns,
		isGridLayout,
		rootCssVars,
		effectiveGap,
		effectivePitchHeight,
		pageData: virtualDataset.pageRows,
		pageRows: virtualDataset.pageRows,
		iteratorItems: virtualDataset.datasetItems,
		inMemoryDatasetRows: virtualDataset.inMemoryDatasetRows,
		displayRows: virtualDataset.displayRows,
		startIndex: virtualDataset.startIndex,
		topSpacerHeight: virtualDataset.topSpacerHeight,
		bottomSpacerHeight: virtualDataset.bottomSpacerHeight,
		containerCssVars: virtualDataset.containerCssVars,
		rowIdKey: virtualDataset.rowIdKey,
		getRowKey: virtualDataset.getRowKey,
		isRowSelected: virtualDataset.isRowSelected,
		isRowIndeterminate: virtualDataset.isRowIndeterminate,
		isAllSelected: virtualDataset.isAllSelected,
		isIndeterminate: virtualDataset.isIndeterminate,
		handleSelectAll,
		toggleRow,
		bindContainerRef,
		onScroll,
		onKeyDownDown,
		onKeyDownUp,
		scrollToIndex: virtualDataset.scrollToIndex,
		currentPage,
		pageSize: virtualDataset.pageSize,
		effectivePageSize: virtualDataset.effectivePageSize,
		filter: virtualDataset.filter,
		loading: virtualDataset.loading,
		initialLoad: virtualDataset.initialLoad,
		isLoading,
		error: virtualDataset.error,
		retry: virtualDataset.retry,
		dpRowCount: virtualDataset.dpRowCount,
		dpRowCountMeta: virtualDataset.dpRowCountMeta,
		isRowCountApproximate: virtualDataset.isRowCountApproximate,
		dpFilter: virtualDataset.dpFilter,
		activeFilter: virtualDataset.activeFilter,
		deliveredRowsCache: virtualDataset.deliveredRowsCache,
		setCurrentPage,
		setPageSize,
		continueLoading,
		setFilter,
		setLayout,
		setColumns,
		setSelectedRows,
		setSelectAll,
		setUnselectedRows,
		setSelectAllScope
	}
}
