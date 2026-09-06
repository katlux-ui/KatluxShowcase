import { ref, watch } from 'vue'
import { ADataProvider } from '@katlux/providers'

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
	const selectedRows = props.dataProvider.selectedRows
	const selectAll = props.dataProvider.selectAll

	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const getRowId = (row: any) => row?.[idKey] ?? row?.id ?? row

	// Function to get unique row key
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

	let isInternalUpdating = false

	// When selectAll is toggled by user:
	watch(selectAll, (newVal) => {
		if (isInternalUpdating) return
		const pageRows = props.dataProvider.pageData.value || []
		if (newVal === false) {
			// Deselect all items on current page
			const pageIds = new Set(pageRows.map(getRowId))
			selectedRows.value = selectedRows.value.filter((r: any) => !pageIds.has(getRowId(r)))
		} else {
			// Select all items on current page without duplicating
			const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
			const newSelections = pageRows.filter((r: any) => !currentSelectedIds.has(getRowId(r)))
			selectedRows.value = [...selectedRows.value, ...newSelections]
		}
	})

	// When pageData or selectedRows change, update selectAll to match current page selection state
	watch([props.dataProvider.pageData, selectedRows], () => {
		const pageRows = props.dataProvider.pageData.value || []
		if (pageRows.length === 0) {
			isInternalUpdating = true
			selectAll.value = false
			isInternalUpdating = false
			return
		}

		const selectedIds = new Set(selectedRows.value.map(getRowId))
		const allCurrentSelected = pageRows.every((r: any) => selectedIds.has(getRowId(r)))

		isInternalUpdating = true
		selectAll.value = allCurrentSelected
		isInternalUpdating = false
	}, { immediate: true })

	return {
		selectedRows,
		selectAll,
		getRowKey
	}
}
