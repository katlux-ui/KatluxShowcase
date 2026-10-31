import { ref, watch, computed } from 'vue'
import type { IKDatatableAction, TDataRow, IDataFilter } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'

export interface KBulkActionsProps {
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
	unselectedRows?: TDataRow[]
	totalCount?: number
	filter?: IDataFilter | null
	idKey?: string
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
			const idKey = props.idKey || 'id'
			const getRowKey = (r: any) => r?.[idKey] ?? r?.id ?? r?._id ?? r
			const selectedRowKeys = (props.selectedRows || []).map(getRowKey)
			const unselectedRowKeys = (props.unselectedRows || []).map(getRowKey)

			const applicableRows = getApplicableRows(act, props.selectedRows, props.selectAll)

			// Informative warning when selectAll is active with empty selectedRows
			if (props.selectAll && (!props.selectedRows || props.selectedRows.length === 0)) {
				console.warn(`[KBulkActions] Bulk action "${act.label}" executed in selectAll mode with an empty row array. Handlers must inspect the "isAllSelected" flag and "filter" parameter to perform dataset/query-level operations.`)
			}

			// Attach context properties directly to applicableRows array for destructuring
			const payload = [...applicableRows]
			Object.defineProperties(payload, {
				isAllSelected: { value: Boolean(props.selectAll), enumerable: false, configurable: true, writable: true },
				selectedRows: { value: props.selectedRows || [], enumerable: false, configurable: true, writable: true },
				selectedRowKeys: { value: selectedRowKeys, enumerable: false, configurable: true, writable: true },
				unselectedRows: { value: props.unselectedRows || [], enumerable: false, configurable: true, writable: true },
				unselectedRowKeys: { value: unselectedRowKeys, enumerable: false, configurable: true, writable: true },
				filter: { value: props.filter, enumerable: false, configurable: true, writable: true }
			})

			act.action(payload, props.selectAll, props.filter)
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
