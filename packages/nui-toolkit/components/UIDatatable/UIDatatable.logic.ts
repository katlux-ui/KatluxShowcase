import { ref, watch } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'

export interface UIDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
}

export const UIDatatableDefaultProps = {
	visibleFields: null,
}

export function useUIDatatableLogic(props: UIDatatableProps) {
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
