import { ref, watch } from 'vue'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'

export interface UIDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
}

export const UIDatatableDefaultProps = {
	visibleFields: null,
}

export function useUIDatatableLogic(props: UIDatatableProps) {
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
