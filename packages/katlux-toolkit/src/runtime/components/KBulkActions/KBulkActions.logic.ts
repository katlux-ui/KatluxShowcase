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
	dataProvider?: CFlatClientDataProvider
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

	// 1. Check if action is explicitly declared as bulk or has bulk arity (rows, selectAll)
	const isBulkAction = (action as any).isBulk === true || (action as any).bulk === true || (action as any).scope === 'bulk' || (typeof action.visible === 'function' && action.visible.length >= 2)
	if (isBulkAction) {
		try {
			const isVisible = Boolean(action.visible(selectedRows || [], selectAll))
			return isVisible ? (selectedRows || []) : []
		} catch (err) {
			console.error(`[KBulkActions] Error evaluating bulk action visible predicate for "${action.label}":`, err)
			return []
		}
	}

	// If selectAll is true and no selected rows, per-row predicates cannot be evaluated
	if (selectAll && (!selectedRows || selectedRows.length === 0)) {
		return []
	}

	// 2. Check if action is explicitly declared as a per-row predicate
	if ((action as any).isBulk === false || (action as any).scope === 'row') {
		return (selectedRows || []).filter(row => {
			try {
				return Boolean(action.visible!(row))
			} catch (err) {
				console.error(`[KBulkActions] Error evaluating row visible predicate for "${action.label}":`, err)
				return false
			}
		})
	}

	// 3. Inspect single-parameter predicate safely using a hybrid probe
	let isBulkPredicate = false
	if (typeof action.visible === 'function' && selectedRows && selectedRows.length > 0) {
		let accessedArrayMethod = false
		let accessedRowProperty = false
		const sampleRow = selectedRows[0] || {}

		const probe = new Proxy(sampleRow, {
			get(target, prop, receiver) {
				if (typeof prop === 'string' && ['length', 'filter', 'map', 'slice', 'forEach', 'some', 'every', 'find', 'includes', 'reduce'].includes(prop)) {
					accessedArrayMethod = true
					if (prop === 'length') return selectedRows.length
					if (typeof (selectedRows as any)[prop] === 'function') {
						return (selectedRows as any)[prop].bind(selectedRows)
					}
				}
				if (typeof prop === 'string' && prop in target) {
					accessedRowProperty = true
				}
				return Reflect.get(target, prop, receiver)
			}
		})

		try {
			const probeResult = action.visible(probe)
			if (accessedArrayMethod && !accessedRowProperty) {
				isBulkPredicate = true
			} else if (accessedRowProperty) {
				isBulkPredicate = false
			} else if (typeof probeResult === 'boolean') {
				// No specific array method or row property accessed; determine by parameter name if available
				const fnStr = action.visible.toString()
				const paramMatch = fnStr.match(/^(?:async\s*)?(?:function\s*\w*\s*)?\(([^)]*)\)/) || fnStr.match(/^(?:async\s*)?([a-zA-Z0-9_$]+)\s*=>/)
				const paramName = paramMatch ? paramMatch[1].trim().split(/[\s,]+/)[0] : ''
				if (['rows', 'items', 'selection', 'records'].includes(paramName)) {
					isBulkPredicate = true
				}
			}
		} catch (err) {
			console.error(`[KBulkActions] Error probing visible predicate for "${action.label}":`, err)
			return []
		}
	}

	if (isBulkPredicate) {
		try {
			const isVisible = Boolean(action.visible(selectedRows || [], selectAll))
			return isVisible ? (selectedRows || []) : []
		} catch (err) {
			console.error(`[KBulkActions] Error evaluating bulk action visible predicate for "${action.label}":`, err)
			return []
		}
	}

	// 4. Default to per-row filtering with informative error logging
	return (selectedRows || []).filter(row => {
		try {
			return Boolean(action.visible!(row))
		} catch (err) {
			console.error(`[KBulkActions] Error evaluating row visible predicate for "${action.label}":`, err)
			return false
		}
	})
}

export function useKBulkActionsLogic(props: KBulkActionsProps) {
	const selected = ref<IKDatatableAction | null>(null)
	const dp = props.dataProvider ?? new CFlatClientDataProvider()

	const visibleBulkActions = computed(() => {
		return props.bulkActions.filter(action => {
			if (!action.visible) return true
			if (!props.selectAll && (!props.selectedRows || props.selectedRows.length === 0)) {
				try {
					return Boolean(action.visible([], props.selectAll))
				} catch (err) {
					console.error(`[KBulkActions] Error evaluating action visible predicate for "${action.label}":`, err)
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
