import { ref, computed, watch, isRef, type Ref } from 'vue'
import { ADataProvider, type IDataSort, type IDataFilter } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	emptyStateText?: string
	emptyFilterStateText?: string
	currentPage?: number
	pageSize?: number
	sortList?: IDataSort[]
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}

export type KDatatableEmits = {
	(e: 'update:currentPage', page: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'update:sortList', sortList: IDataSort[]): void
	(e: 'update:filter', filter: IDataFilter | null): void
	(e: 'update:selectedRows', rows: any[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'update:unselectedRows', rows: any[]): void
	(e: 'update:selectAllScope', scope: 'page' | 'dataset'): void
}

export const KDatatableDefaultProps = {
	visibleFields: null,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
	virtualScroll: false,
	itemHeight: undefined,
	viewportHeight: 500,
	buffer: 5,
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
	} = useDataProvider(props.dataProvider)

	const selectedRows: Ref<any[]> = isRef(props.selectedRows)
		? (props.selectedRows as Ref<any[]>)
		: ref(props.selectedRows !== undefined ? props.selectedRows : [])
	const selectAll: Ref<boolean> = isRef(props.selectAll)
		? (props.selectAll as Ref<boolean>)
		: ref(props.selectAll !== undefined ? props.selectAll : false)

	const rawScope = isRef(props.selectAllScope) ? (props.selectAllScope as Ref<'page' | 'dataset'>).value : props.selectAllScope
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

	const unselectedRows: Ref<any[]> = isRef(props.unselectedRows)
		? (props.unselectedRows as Ref<any[]>)
		: ref(props.unselectedRows !== undefined ? props.unselectedRows : [])

	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const getRowId = (row: any) => row?.[idKey] ?? row?.id ?? row

	const pageRows = computed<any[]>((): any[] => {
		if (props.dataProvider?.pageData && isRef(props.dataProvider.pageData)) {
			return (props.dataProvider.pageData.value as any[]) || []
		}
		return (pageData.value as any[]) || []
	})

	const getRowKey = (row: any, index: number): string | number => {
		if (row && row[idKey] !== undefined && row[idKey] !== null) {
			return row[idKey]
		}
		if (row && row.id !== undefined && row.id !== null) {
			return row.id
		}
		if (row && row._id !== undefined && row._id !== null) {
			return row._id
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
			if (val !== undefined && val !== selectedRows.value) {
				selectedRows.value = val
			}
		}, { deep: true })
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
			if (val !== undefined && val !== unselectedRows.value) {
				unselectedRows.value = val
			}
		}, { deep: true })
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
				emit?.('update:selectAll', false)
				emit?.('update:unselectedRows', [])
				emit?.('update:selectedRows', [])
			}
			emit?.('update:filter', newVal)
		}
	}, { deep: true })

	let lastSyncedSelectAll: boolean = Boolean(selectAll.value)

	const getTargetRows = (): any[] => {
		if (props.virtualScroll) {
			const dp = props.dataProvider as any
			if (Array.isArray(dp?.rowMap)) return dp.rowMap
			if (Array.isArray(dp?.rowMap?.value)) return dp.rowMap.value
			if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
			if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
			if (Array.isArray(dp?.filteredData?.value)) return dp.filteredData.value
			if (Array.isArray(dp?.filteredData)) return dp.filteredData
			if (Array.isArray(dp?.allData?.value)) return dp.allData.value
			if (Array.isArray(dp?.allData)) return dp.allData
			if (Array.isArray(dp?.data)) return dp.data
		}
		return pageRows.value
	}

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (newVal === lastSyncedSelectAll) return
		lastSyncedSelectAll = newVal
		if (selectAllScope.value === 'dataset') {
			unselectedRows.value = []
			selectedRows.value = []
		} else {
			const currentRows = getTargetRows()
			if (newVal === false) {
				const pageIds = new Set(currentRows.map(getRowId))
				selectedRows.value = selectedRows.value.filter((r: any) => !pageIds.has(getRowId(r)))
			} else {
				const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
				const newSelections = currentRows.filter((r: any) => !currentSelectedIds.has(getRowId(r)))
				selectedRows.value = [...selectedRows.value, ...newSelections]
			}
		}
		emit?.('update:selectedRows', selectedRows.value)
		emit?.('update:selectAll', newVal)
		emit?.('update:unselectedRows', unselectedRows.value)
	})

	// When selectedRows change, emit
	watch(() => selectedRows.value, (newVal) => {
		emit?.('update:selectedRows', newVal || [])
	}, { deep: true })

	watch(() => unselectedRows.value, (newVal) => {
		emit?.('update:unselectedRows', newVal || [])
	}, { deep: true })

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
		getRowKey,
		pageData: pageRows
	}
}
