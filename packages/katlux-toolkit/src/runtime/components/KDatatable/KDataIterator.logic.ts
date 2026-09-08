import { watch } from 'vue'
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
	const selectedRows = (props.dataProvider?.selectedRows && !(props.dataProvider?.selectedRows as any)?.__v_skip)
		? props.dataProvider.selectedRows
		: dpSelectedRows
	const selectAll = (props.dataProvider?.selectAll && !(props.dataProvider?.selectAll as any)?.__v_skip)
		? props.dataProvider.selectAll
		: dpSelectAll

	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const getRowId = (row: any) => row?.[idKey] ?? row?.id ?? row

	let isInternalUpdating = false
	const getPageRows = () => (props.dataProvider?.pageData?.value ?? props.dataProvider?.pageData ?? pageData.value) || []

	const syncToProvider = () => {
		if (props.dataProvider?.selectedRows && props.dataProvider.selectedRows !== selectedRows) {
			props.dataProvider.selectedRows.value = selectedRows.value
		}
		if (props.dataProvider?.selectAll && props.dataProvider.selectAll !== selectAll) {
			props.dataProvider.selectAll.value = selectAll.value
		}
	}

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (isInternalUpdating) return
		const currentRows = getPageRows()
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
		const currentSelectedIds = new Set(selectedRows.value.map(getRowId))
		const allSelected = currentRows.every((r: any) => currentSelectedIds.has(getRowId(r)))
		if (selectAll.value !== allSelected) {
			isInternalUpdating = true
			selectAll.value = allSelected
			isInternalUpdating = false
		}
		syncToProvider()
	}, { deep: true })

	// Sync props with dataProvider if they change
	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			// Consumer filter hook
		}
	})

	watch(() => props.itemsPerPage, (newVal) => {
		if (newVal !== undefined && newVal !== props.dataProvider?.pageSize?.value) {
			if (typeof props.dataProvider?.setPageSize === 'function') {
				props.dataProvider.setPageSize(newVal)
			} else if (props.dataProvider?.pageSize) {
				props.dataProvider.pageSize.value = newVal
			}
		}
	})

	watch(() => props.page, (newVal) => {
		if (newVal !== undefined && newVal !== props.dataProvider?.currentPage?.value) {
			if (typeof props.dataProvider?.setCurrentPage === 'function') {
				props.dataProvider.setCurrentPage(newVal)
			} else if (props.dataProvider?.currentPage) {
				props.dataProvider.currentPage.value = newVal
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
