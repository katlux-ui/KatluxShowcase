import { ref, watch, computed } from 'vue'
import type { IKDatatableAction, TDataRow } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'

export interface KBulkActionsProps {
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}

export const KBulkActionsDefaultProps = {}

export function getApplicableRows(
	action: IKDatatableAction,
	selectedRows: TDataRow[],
	selectAll: boolean
): TDataRow[] {
	if (!action.visible) {
		return selectedRows || []
	}
	if (!selectedRows || selectedRows.length === 0) {
		return []
	}

	// 1. Check if action is explicitly bulk or declares bulk arity (rows, selectAll)
	const isBulkAction = (action as any).isBulk || (typeof action.visible === 'function' && action.visible.length >= 2)
	if (isBulkAction) {
		try {
			const isVisible = action.visible(selectedRows, selectAll)
			return isVisible ? selectedRows : []
		} catch {
			return selectedRows
		}
	}

	// 2. Check if visible is a per-row predicate
	let isPerRowPredicate = false
	try {
		const testResult = action.visible(selectedRows[0])
		if (typeof testResult === 'boolean') {
			isPerRowPredicate = true
		}
	} catch {
		isPerRowPredicate = false
	}

	if (isPerRowPredicate) {
		return selectedRows.filter(row => {
			try {
				return Boolean(action.visible!(row))
			} catch {
				return false
			}
		})
	}

	// 3. Fallback: treat visible as bulk predicate (rows, selectAll)
	try {
		const isVisible = action.visible(selectedRows, selectAll)
		return isVisible ? selectedRows : []
	} catch {
		return selectedRows
	}
}

export function useKBulkActionsLogic(props: KBulkActionsProps) {
	const selected = ref<IKDatatableAction | null>(null)
	const dp = new CFlatClientDataProvider()

	const visibleBulkActions = computed(() => {
		return props.bulkActions.filter(action => {
			if (!action.visible) return true
			if (!props.selectedRows || props.selectedRows.length === 0) {
				try {
					return Boolean(action.visible([], props.selectAll))
				} catch {
					return false
				}
			}
			const applicable = getApplicableRows(action, props.selectedRows, props.selectAll)
			return applicable.length > 0
		})
	})

	watch(visibleBulkActions, (actions) => {
		dp.setData(actions.map((row) => ({
			...row,
			label: row.label,
			action: row.action
		})))
	}, { immediate: true })

	function doAction(action: any) {
		const act = action as IKDatatableAction
		if (act && act.action) {
			const applicableRows = getApplicableRows(act, props.selectedRows, props.selectAll)
			act.action(applicableRows, props.selectAll)
		}
	}

	return {
		selected,
		dp,
		doAction,
		visibleBulkActions,
		getApplicableRows
	}
}
