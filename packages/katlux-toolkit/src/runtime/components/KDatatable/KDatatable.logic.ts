import { ref, watch, isRef, type Ref } from 'vue'
import { ADataProvider } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	emptyStateText?: string
	emptyFilterStateText?: string
}

export const KDatatableDefaultProps = {
	visibleFields: null,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
}

export function useKDatatableLogic(props: KDatatableProps) {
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
	const getPageRows = (): any[] => {
		const dpData = props.dataProvider?.pageData
		if (isRef(dpData)) return (dpData as any).value || []
		if (Array.isArray(dpData)) return dpData
		return pageData.value || []
	}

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

	const syncToProvider = () => {
		if (props.dataProvider) {
			if (typeof (props.dataProvider as any).setSelectedRows === 'function') {
				(props.dataProvider as any).setSelectedRows(selectedRows.value)
			} else if (isRef(props.dataProvider.selectedRows)) {
				props.dataProvider.selectedRows.value = selectedRows.value
			} else {
				props.dataProvider.selectedRows = selectedRows.value
			}

			if (typeof (props.dataProvider as any).setSelectAll === 'function') {
				(props.dataProvider as any).setSelectAll(selectAll.value)
			} else if (isRef(props.dataProvider.selectAll)) {
				props.dataProvider.selectAll.value = selectAll.value
			} else {
				props.dataProvider.selectAll = selectAll.value
			}
		}
	}

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (isInternalUpdating) return
		const currentRows = getPageRows()
		if (newVal === false) {
			// Deselect all items on current page
			const pageIds = new Set(currentRows.map(getRowId))
			selectedRows.value = selectedRows.value.filter((r: any) => !pageIds.has(getRowId(r)))
		} else {
			// Select all items on current page without duplicating
			const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
			const newSelections = currentRows.filter((r: any) => !currentSelectedIds.has(getRowId(r)))
			selectedRows.value = [...selectedRows.value, ...newSelections]
		}
		syncToProvider()
	})

	// When pageData or selectedRows change, update selectAll to match current page selection state
	watch([getPageRows, () => selectedRows.value], () => {
		const currentRows = getPageRows()
		if (currentRows.length === 0) {
			if (selectAll.value) {
				isInternalUpdating = true
				selectAll.value = false
				isInternalUpdating = false
				syncToProvider()
			}
			return
		}

		const selectedIds = new Set(selectedRows.value.map(getRowId))
		const allCurrentSelected = currentRows.every((r: any) => selectedIds.has(getRowId(r)))

		if (selectAll.value !== allCurrentSelected) {
			isInternalUpdating = true
			selectAll.value = allCurrentSelected
			isInternalUpdating = false
		}
		syncToProvider()
	}, { immediate: true })

	// Sync changes made to selectedRows back to provider
	watch(() => selectedRows.value, () => {
		syncToProvider()
	}, { deep: true })

	return {
		selectedRows,
		selectAll,
		getRowKey,
		pageData
	}
}
