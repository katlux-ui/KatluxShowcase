import { ref, watch } from 'vue'
import type { IDatatableAction, TDataRow } from '../../services/types'
import { CClientSideDataProvider } from '../../services/DataProvider/CClientSideDataProvider'

export interface BulkActionsProps {
	bulkActions: IDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}

export const BulkActionsDefaultProps = {}

export function useBulkActionsLogic(props: BulkActionsProps) {
	const selected = ref<IDatatableAction | null>(null)
	const dp = new CClientSideDataProvider()

	watch(() => props.bulkActions, (actions) => {
		dp.setData(actions.map((row) => ({
			label: row.label,
			action: row.action
		})))
	}, { immediate: true })

	function doAction(action: any) {
		const act = action as IDatatableAction
		if (act && act.action) {
			act.action(props.selectedRows, props.selectAll)
		}
	}

	return {
		selected,
		dp,
		doAction
	}
}
