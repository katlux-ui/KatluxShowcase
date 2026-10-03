import { ref, watch, computed } from 'vue'
import type { IKDatatableAction, TDataRow } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'

export interface KBulkActionsProps {
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
	filter?: any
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
	if (!selectAll && (!selectedRows || selectedRows.length === 0)) {
		return []
	}

	// 1. Check if action is explicitly bulk or declares bulk arity (rows, selectAll)
	const isBulkAction = (action as any).isBulk || (action as any).bulk || (typeof action.visible === 'function' && action.visible.length >= 2)
	if (isBulkAction) {
		try {
			const isVisible = action.visible(selectedRows || [], selectAll)
			return isVisible ? (selectedRows || []) : []
		} catch {
			return selectedRows || []
		}
	}

	// If selectAll is true and no selected rows, action is applicable
	if (selectAll && (!selectedRows || selectedRows.length === 0)) {
		return []
	}

	// 2. Check if visible is a single-parameter bulk predicate (rows) or per-row predicate (row)
	let isPerRowPredicate = false
	if (typeof action.visible === 'function' && selectedRows && selectedRows.length > 0) {
		try {
			const arrayResult = action.visible(selectedRows)
			const singleResult = action.visible(selectedRows[0])
			if (typeof arrayResult === 'boolean' && typeof singleResult !== 'boolean') {
				// Function expects the full array of selected rows
				return arrayResult ? selectedRows : []
			}
			if (typeof singleResult === 'boolean') {
				isPerRowPredicate = true
			}
		} catch {
			isPerRowPredicate = false
		}
	}

	if (isPerRowPredicate) {
		return (selectedRows || []).filter(row => {
			try {
				return Boolean(action.visible!(row))
			} catch {
				return false
			}
		})
	}

	// 3. Fallback: treat visible as bulk predicate (rows, selectAll)
	try {
		const isVisible = action.visible(selectedRows || [], selectAll)
		return isVisible ? (selectedRows || []) : []
	} catch {
		return selectedRows || []
	}
}

export function useKBulkActionsLogic(props: KBulkActionsProps) {
	const selected = ref<IKDatatableAction | null>(null)
	const dp = new CFlatClientDataProvider()

	const visibleBulkActions = computed(() => {
		return props.bulkActions.filter(action => {
			if (!action.visible) return true
			if (!props.selectAll && (!props.selectedRows || props.selectedRows.length === 0)) {
				try {
					return Boolean(action.visible([], props.selectAll))
				} catch {
					return false
				}
			}
			const applicable = getApplicableRows(action, props.selectedRows, props.selectAll)
			return props.selectAll || applicable.length > 0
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
			act.action(applicableRows, props.selectAll, props.filter)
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
