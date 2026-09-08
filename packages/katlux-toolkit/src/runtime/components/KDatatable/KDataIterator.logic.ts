import { ref, watch } from 'vue'
import { ADataProvider } from '@katlux/providers'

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
	const selectedRows = props.dataProvider.selectedRows
	const selectAll = props.dataProvider.selectAll

	watch(() => selectAll.value, (newVal) => {
		if (newVal === false) {
			selectedRows.value = []
		} else {
			selectedRows.value = [...(props.dataProvider.pageData.value || [])]
		}
	})

	// Sync props with dataProvider if they change
	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			// This might need more complex logic depending on how search is handled in dataProvider
			// For now, we assume search maps to a filter. But mapping a search string to an IDataFilter 
			// usually happens in the consumer (e.g. dataIterator.vue). 
			// If we want it here, we'd need useFilterLogic.
		}
	})

	watch(() => props.itemsPerPage, (newVal) => {
		if (newVal !== undefined && newVal !== props.dataProvider.pageSize.value) {
			props.dataProvider.setPageSize(newVal)
		}
	})

	watch(() => props.page, (newVal) => {
		if (newVal !== undefined && newVal !== props.dataProvider.currentPage.value) {
			props.dataProvider.setCurrentPage(newVal)
		}
	})

	return {
		selectedRows,
		selectAll
	}
}
