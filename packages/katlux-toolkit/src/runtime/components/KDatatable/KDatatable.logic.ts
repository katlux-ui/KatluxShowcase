import { ref, computed, watch, unref, isRef, type Ref } from 'vue'
import type { TDataRow } from '@katlux/providers'
import type { IDataProviderLike, KDatatableProps, KDatatableEmits } from '@katlux/toolkit/types'
import { useDataProvider } from '../../composables/useDataProvider'

export type { KDatatableProps, KDatatableEmits } from '@katlux/toolkit/types'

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
		if (a[i] !== b[i]) return false
	}
	return true
}

export function useKDatatableLogic(props: KDatatableProps, emit?: KDatatableEmits) {
	const {
		pageData,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		sortList: dpSortList,
		filter: dpFilter,
		setCurrentPage,
		setPageSize,
		setSortList,
		setFilter
	} = useDataProvider(() => props.dataProvider)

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

	const unselectedRows: Ref<TDataRow[]> = isRef(props.unselectedRows)
		? (props.unselectedRows as Ref<TDataRow[]>)
		: ref(props.unselectedRows !== undefined ? props.unselectedRows : [])

	const idKey = computed(() => (props.dataProvider as unknown as IDataProviderLike)?.idKey || 'id')
	const getRowId = (row: TDataRow | null | undefined): unknown => row?.[idKey.value] ?? row?.id ?? row

	const pageRows = computed<TDataRow[]>((): TDataRow[] => {
		return (pageData.value as TDataRow[]) || []
	})

	const getRowKey = (row: TDataRow | null | undefined, index: number): string | number => {
		const key = idKey.value
		if (row && row[key] !== undefined && row[key] !== null) {
			return row[key] as string | number
		}
		if (row && row.id !== undefined && row.id !== null) {
			return row.id as string | number
		}
		if (row && row._id !== undefined && row._id !== null) {
			return row._id as string | number
		}
		return index
	}

	// Two-way sync: watch external props and sync to provider
	watch(() => props.currentPage, (val) => {
		if (val !== undefined && val !== dpCurrentPage.value) {
			setCurrentPage(val)
		}
	})

	watch(() => props.pageSize, (val) => {
		if (val !== undefined && val !== dpPageSize.value) {
			setPageSize(val)
		}
	})

	watch(() => props.sortList, (val) => {
		if (val !== undefined && JSON.stringify(val) !== JSON.stringify(dpSortList.value)) {
			setSortList(val)
		}
	}, { deep: true })

	watch(() => props.filter, (val) => {
		if (val !== undefined && JSON.stringify(val) !== JSON.stringify(dpFilter.value)) {
			setFilter(val)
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

	// Two-way sync: provider changes emit update events to parent
	watch(dpCurrentPage, (newVal) => {
		if (props.virtualScroll) return
		emit?.('update:currentPage', newVal)
	})

	watch(dpPageSize, (newVal) => {
		emit?.('update:pageSize', newVal)
	})

	watch(dpSortList, (newVal, oldVal) => {
		if (JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
			emit?.('update:sortList', newVal)
		}
	}, { deep: true })

	watch(dpFilter, (newVal, oldVal) => {
		if (JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
			if (selectAll.value) {
				selectAll.value = false
				unselectedRows.value = []
				selectedRows.value = []
			}
			emit?.('update:filter', newVal)
		}
	}, { deep: true })

	let lastSyncedSelectAll: boolean = Boolean(selectAll.value)
	let hasPresetSelectedRowsUpdate = false
	let hasPresetUnselectedRowsUpdate = false
	let lastEmittedSelectedRows: TDataRow[] | undefined
	let lastEmittedUnselectedRows: TDataRow[] | undefined

	const setSelectedRowsFromPreset = (val: TDataRow[]) => {
		if (val !== selectedRows.value) {
			hasPresetSelectedRowsUpdate = true
			selectedRows.value = val
		}
	}

	const setUnselectedRowsFromPreset = (val: TDataRow[]) => {
		if (val !== unselectedRows.value) {
			hasPresetUnselectedRowsUpdate = true
			unselectedRows.value = val
		}
	}

	const extractRowsArray = (val: unknown): TDataRow[] | null => {
		const resolved = isRef(val)
			? val.value
			: (val && typeof val === 'object' && 'value' in val ? (val as { value?: unknown }).value : val)
		return Array.isArray(resolved) ? (resolved as TDataRow[]) : null
	}

	const getTargetRows = (): TDataRow[] => {
		if (props.virtualScroll) {
			const dp = props.dataProvider as unknown as IDataProviderLike
			return (
				extractRowsArray(dp?.rowMap) ||
				extractRowsArray(dp?.allVisibleRows) ||
				extractRowsArray(dp?.filteredData) ||
				extractRowsArray(dp?.allData) ||
				extractRowsArray(dp?.data) ||
				pageRows.value
			)
		}
		return pageRows.value
	}

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (newVal === lastSyncedSelectAll) return
		lastSyncedSelectAll = newVal
		const skipSelectedSync = hasPresetSelectedRowsUpdate
		const skipUnselectedSync = hasPresetUnselectedRowsUpdate
		hasPresetSelectedRowsUpdate = false
		hasPresetUnselectedRowsUpdate = false
		if (!skipUnselectedSync && selectAllScope.value === 'dataset') {
			unselectedRows.value = []
		}
		if (!skipSelectedSync) {
			if (selectAllScope.value === 'dataset') {
				selectedRows.value = []
			} else {
				const currentRows = getTargetRows()
				if (newVal === false) {
					const pageIds = new Set(currentRows.map(getRowId))
					selectedRows.value = selectedRows.value.filter((r: TDataRow) => !pageIds.has(getRowId(r)))
				} else {
					const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
					const newSelections = currentRows.filter((r: TDataRow) => !currentSelectedIds.has(getRowId(r)))
					selectedRows.value = [...selectedRows.value, ...newSelections]
				}
			}
		}
		emit?.('update:selectAll', newVal)
	})

	// When selectedRows change, emit
	watch(() => selectedRows.value, (newVal) => {
		if (hasPresetSelectedRowsUpdate) {
			queueMicrotask(() => {
				hasPresetSelectedRowsUpdate = false
			})
		}
		const normalized = newVal || []
		if (areRowArraysEqual(normalized, lastEmittedSelectedRows)) return
		lastEmittedSelectedRows = [...normalized]
		emit?.('update:selectedRows', normalized)
	})

	watch(() => unselectedRows.value, (newVal) => {
		if (hasPresetUnselectedRowsUpdate) {
			queueMicrotask(() => {
				hasPresetUnselectedRowsUpdate = false
			})
		}
		const normalized = newVal || []
		if (areRowArraysEqual(normalized, lastEmittedUnselectedRows)) return
		lastEmittedUnselectedRows = [...normalized]
		emit?.('update:unselectedRows', normalized)
	})

	watch(() => selectAllScope.value, (newVal) => {
		emit?.('update:selectAllScope', newVal)
	})

	return {
		selectedRows,
		selectAll,
		selectAllScope,
		unselectedRows,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		sortList: dpSortList,
		filter: dpFilter,
		setCurrentPage,
		setPageSize,
		setSortList,
		setFilter,
		setSelectedRowsFromPreset,
		setUnselectedRowsFromPreset,
		getRowKey,
		pageData: pageRows
	}
}
