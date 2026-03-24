import { ref, watch } from 'vue'
import type { IKDatatableAction, TDataRow } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'

export interface KBulkActionsProps {
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}

export const KBulkActionsDefaultProps = {}

export function useKBulkActionsLogic(props: KBulkActionsProps) {
	const selected = ref<IKDatatableAction | null>(null)
	const dp = new CFlatClientDataProvider()

	watch(() => props.bulkActions, (actions) => {
		dp.setData(actions.map((row) => ({
			label: row.label,
			action: row.action
		})))
	}, { immediate: true })

	function doAction(action: any) {
		const act = action as IKDatatableAction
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
