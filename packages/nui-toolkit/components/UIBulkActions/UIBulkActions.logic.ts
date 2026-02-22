import { ref, watch } from 'vue'
import type { IUIDatatableAction, TDataRow } from '@nui/providers/services/types.ts'
import { CFlatClientDataProvider } from '@nui/providers/services/DataProvider/CFlatClientDataProvider.ts'

export interface UIBulkActionsProps {
	bulkActions: IUIDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}

export const UIBulkActionsDefaultProps = {}

export function useUIBulkActionsLogic(props: UIBulkActionsProps) {
	const selected = ref<IUIDatatableAction | null>(null)
	const dp = new CFlatClientDataProvider()

	watch(() => props.bulkActions, (actions) => {
		dp.setData(actions.map((row) => ({
			label: row.label,
			action: row.action
		})))
	}, { immediate: true })

	function doAction(action: any) {
		const act = action as IUIDatatableAction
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
