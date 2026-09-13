import { ref, watch, computed, isRef, type Ref } from 'vue'
import { ADataProvider } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KDataIteratorProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	loading?: boolean
	search?: string
	itemsPerPage?: number
	page?: number
}

export const KDataIteratorDefaultProps = {
	visibleFields: null,
	loading: false,
	search: '',
	itemsPerPage: 10,
	page: 1
}

export function useKDataIteratorLogic(props: KDataIteratorProps) {
	const { pageData, selectedRows: dpSelectedRows, selectAll: dpSelectAll, loading: dpLoading, initialLoad: dpInitialLoad } = useDataProvider(props.dataProvider)
	const selectedRows: Ref<any[]> = isRef(props.dataProvider?.selectedRows)
		? (props.dataProvider.selectedRows as Ref<any[]>)
		: dpSelectedRows
	const selectAll: Ref<boolean> = isRef(props.dataProvider?.selectAll)
		? (props.dataProvider.selectAll as Ref<boolean>)
		: dpSelectAll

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

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (isInternalUpdating) return
		const currentRows = pageRows.value
		if (newVal === false) {
			const pageIds = new Set(currentRows.map(getRowId))
			selectedRows.value = selectedRows.value.filter((r: any) => !pageIds.has(getRowId(r)))
		} else {
			const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
			const newSelections = currentRows.filter((r: any) => !currentSelectedIds.has(getRowId(r)))
			selectedRows.value = [...selectedRows.value, ...newSelections]
		}
		syncToProvider()
	})

	// When pageData or selectedRows change, update selectAll to match current page selection state
	watch([pageRows, () => selectedRows.value], () => {
		const currentRows = pageRows.value
		if (currentRows.length === 0) {
			if (selectAll.value) {
				isInternalUpdating = true
				selectAll.value = false
				isInternalUpdating = false
				syncToProvider()
			}
			return
		}
		const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
		const allSelected = currentRows.every((r: any) => currentSelectedIds.has(getRowId(r)))
		if (selectAll.value !== allSelected) {
			isInternalUpdating = true
			selectAll.value = allSelected
			isInternalUpdating = false
		}
		syncToProvider()
	})

	// Sync props with dataProvider if they change
	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			// Consumer filter hook
		}
	})

	watch(() => props.itemsPerPage, (newVal) => {
		const currentSize = (props.dataProvider as any)?.pageSize?.value ?? props.dataProvider?.pageSize
		if (newVal !== undefined && newVal !== currentSize) {
			if (typeof props.dataProvider?.setPageSize === 'function') {
				props.dataProvider.setPageSize(newVal)
			} else if (props.dataProvider) {
				props.dataProvider.pageSize = newVal
			}
		}
	})

	watch(() => props.page, (newVal) => {
		const currentPage = (props.dataProvider as any)?.currentPage?.value ?? props.dataProvider?.currentPage
		if (newVal !== undefined && newVal !== currentPage) {
			if (typeof props.dataProvider?.setCurrentPage === 'function') {
				props.dataProvider.setCurrentPage(newVal)
			} else if (props.dataProvider) {
				props.dataProvider.currentPage = newVal
			}
		}
	})

	return {
		selectedRows,
		selectAll,
		pageData,
		loading: dpLoading,
		initialLoad: dpInitialLoad
	}
}
