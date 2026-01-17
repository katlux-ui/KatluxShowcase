import { ref, watch } from 'vue'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'

export interface UIDataIteratorProps {
	dataProvider: ADataProvider
}

export const UIDataIteratorDefaultProps = {}

export function useUIDataIteratorLogic(props: UIDataIteratorProps) {
	const selectedRows = ref<any[]>([])
	const selectAll = ref(false)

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
