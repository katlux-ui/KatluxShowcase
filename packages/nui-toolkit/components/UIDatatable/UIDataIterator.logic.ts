import { ref, watch } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'

export interface UIDataIteratorProps {
	dataProvider: ADataProvider
}

export const UIDataIteratorDefaultProps = {}

export function useUIDataIteratorLogic(props: UIDataIteratorProps) {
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
