import { ref, watch, computed, isRef, type Ref } from 'vue'
import { ADataProvider, EDataFilterOperator } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KDataIteratorProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	loading?: boolean
	search?: string
	itemsPerPage?: number
	pageSize?: number
	page?: number
	currentPage?: number
	selectedRows?: any[]
	selectAll?: boolean
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}

export type KDataIteratorEmits = {
	(e: 'update:page', page: number): void
	(e: 'update:currentPage', page: number): void
	(e: 'update:itemsPerPage', size: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'update:search', query: string): void
	(e: 'update:selectedRows', rows: any[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'page-change', page: number): void
	(e: 'search-change', query: string): void
}

export const KDataIteratorDefaultProps = {
	visibleFields: null,
	loading: false,
	search: '',
	itemsPerPage: 10,
	page: 1,
	virtualScroll: false,
	itemHeight: 60,
	viewportHeight: 500,
	buffer: 5
}

export function useKDataIteratorLogic(props: KDataIteratorProps, emit?: KDataIteratorEmits) {
	const {
		pageData,
		selectedRows: dpSelectedRows,
		selectAll: dpSelectAll,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize,
		setFilter
	} = useDataProvider(props.dataProvider)

	const selectedRows: Ref<any[]> = isRef(props.dataProvider?.selectedRows)
		? (props.dataProvider.selectedRows as Ref<any[]>)
		: (props.selectedRows !== undefined ? ref(props.selectedRows) : dpSelectedRows)
	const selectAll: Ref<boolean> = isRef(props.dataProvider?.selectAll)
		? (props.dataProvider.selectAll as Ref<boolean>)
		: (props.selectAll !== undefined ? ref(props.selectAll) : dpSelectAll)

	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const getRowId = (row: any) => row?.[idKey] ?? row?.id ?? row

	let isInternalUpdating = false
	const pageRows = computed<any[]>((): any[] => {
		if (props.dataProvider?.pageData && isRef(props.dataProvider.pageData)) {
			return (props.dataProvider.pageData.value as any[]) || []
		}
		return (pageData.value as any[]) || []
	})

	const syncToProvider = () => {
		if (props.dataProvider) {
			isInternalUpdating = true
			const update = () => {
				if (typeof (props.dataProvider as any).setSelectAll === 'function') {
					(props.dataProvider as any).setSelectAll(selectAll.value)
				} else if (isRef(props.dataProvider.selectAll)) {
					props.dataProvider.selectAll.value = selectAll.value
				} else {
					props.dataProvider.selectAll = selectAll.value
				}

				if (typeof (props.dataProvider as any).setSelectedRows === 'function') {
					(props.dataProvider as any).setSelectedRows(selectedRows.value)
				} else if (isRef(props.dataProvider.selectedRows)) {
					props.dataProvider.selectedRows.value = selectedRows.value
				} else {
					props.dataProvider.selectedRows = selectedRows.value
				}
			}

			try {
				if (typeof (props.dataProvider as any).batchUpdates === 'function') {
					(props.dataProvider as any).batchUpdates(update)
				} else {
					update()
				}
			} finally {
				isInternalUpdating = false
			}
		}
	}

	// Two-way sync: watch external props and sync to provider
	watch([() => props.page, () => props.currentPage], ([p, cp]) => {
		const targetPage = p ?? cp
		if (targetPage !== undefined && targetPage !== dpCurrentPage.value) {
			setCurrentPage(targetPage)
		}
	})

	watch([() => props.itemsPerPage, () => props.pageSize], ([ipp, ps]) => {
		const targetSize = ipp ?? ps
		if (targetSize !== undefined && targetSize !== dpPageSize.value) {
			setPageSize(targetSize)
		}
	})

	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			emit?.('update:search', newVal)
			emit?.('search-change', newVal)
		}
	})

	watch(() => props.selectedRows, (val) => {
		if (val !== undefined && val !== selectedRows.value) {
			selectedRows.value = val
			syncToProvider()
		}
	}, { deep: true })

	watch(() => props.selectAll, (val) => {
		if (val !== undefined && val !== selectAll.value) {
			selectAll.value = val
			syncToProvider()
		}
	})

	// Two-way sync: provider changes emit update events to parent
	watch(dpCurrentPage, (newVal) => {
		emit?.('update:page', newVal)
		emit?.('update:currentPage', newVal)
		emit?.('page-change', newVal)
	})

	watch(dpPageSize, (newVal) => {
		emit?.('update:itemsPerPage', newVal)
		emit?.('update:pageSize', newVal)
	})

	let lastSyncedSelectAll: boolean = Boolean(selectAll.value)

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (isInternalUpdating || newVal === lastSyncedSelectAll) return
		lastSyncedSelectAll = newVal
		const currentRows = pageRows.value
		if (newVal === false) {
			const pageIds = new Set(currentRows.map(getRowId))
			selectedRows.value = selectedRows.value.filter((r: any) => !pageIds.has(getRowId(r)))
		} else {
			const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
			const newSelections = currentRows.filter((r: any) => !currentSelectedIds.has(getRowId(r)))
			selectedRows.value = [...selectedRows.value, ...newSelections]
		}
		emit?.('update:selectedRows', selectedRows.value)
		emit?.('update:selectAll', newVal)
		syncToProvider()
	})

	// When pageData or selectedRows change, update selectAll to match current page selection state
	watch([pageRows, () => selectedRows.value], () => {
		const currentRows = pageRows.value
		if (currentRows.length === 0) {
			if (selectAll.value) {
				lastSyncedSelectAll = false
				isInternalUpdating = true
				selectAll.value = false
				isInternalUpdating = false
				emit?.('update:selectAll', false)
				syncToProvider()
			}
			return
		}
		const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
		const allSelected = currentRows.every((r: any) => currentSelectedIds.has(getRowId(r)))
		if (selectAll.value !== allSelected) {
			lastSyncedSelectAll = allSelected
			isInternalUpdating = true
			selectAll.value = allSelected
			isInternalUpdating = false
			emit?.('update:selectAll', allSelected)
		}
		emit?.('update:selectedRows', selectedRows.value)
		syncToProvider()
	})

	return {
		selectedRows,
		selectAll,
		pageData: pageRows,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize
	}
}
