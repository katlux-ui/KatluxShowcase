import { ref, watch } from 'vue'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'

export interface DataIteratorProps {
	dataProvider: ADataProvider
}

export const DataIteratorDefaultProps = {}

export function useDataIteratorLogic(props: DataIteratorProps) {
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
