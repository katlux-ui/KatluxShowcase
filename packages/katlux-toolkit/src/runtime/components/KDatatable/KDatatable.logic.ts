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

	watch(selectAll, (newVal) => {
		if (newVal === false) {
			selectedRows.value = []
		} else {
			selectedRows.value = [...(props.dataProvider.pageData.value || [])]
		}
	})

	return {
		selectedRows,
		selectAll
	}
}
