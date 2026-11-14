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

function isArrayPropertyAccess(prop: string | symbol): boolean {
	if (typeof prop === 'symbol') return true
	return prop === 'length' || /^\d+$/.test(prop) || Reflect.has(Array.prototype, prop)
}

/**
 * Resolves the subset of `selectedRows` an action applies to without requiring extra action props
 * or `fn.toString()` parameter-name inspection (which breaks under production minification).
 *
 * - 2-argument `visible(rows, selectAll)` predicates are evaluated directly against the selection.
 * - 1-argument `visible(arg)` predicates are probed with an `Array` Proxy: accessing only `Array`
 *   properties/methods evaluates the whole selection; accessing any row property filters per-row.
 */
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

	// Bulk arity predicates (rows, selectAll) always evaluate against the full selection
	if (typeof action.visible === 'function' && action.visible.length >= 2) {
		try {
			const isVisible = Boolean(action.visible(selectedRows || [], selectAll))
			return isVisible ? (selectedRows || []) : []
		} catch (err) {
			console.error(`[KBulkActions] Error evaluating bulk action visible predicate for "${action.label}":`, err)
			return []
		}
	}

	// If selectAll is true and no selected rows, single-arg row predicates cannot be evaluated
	if (selectAll && (!selectedRows || selectedRows.length === 0)) {
		return []
	}

	// Evaluate single-argument predicate with an Array Proxy so Array.isArray(arg) is natively true
	// and any non-Array property access cleanly identifies a per-row predicate without fn.toString()
	const rows = selectedRows || []
	if (typeof action.visible === 'function' && rows.length > 0) {
		let accessedNonArrayProp = false
		const arrayProbe = new Proxy(rows, {
			get(target, prop, receiver) {
				if (!isArrayPropertyAccess(prop)) {
					accessedNonArrayProp = true
				}
				const value = Reflect.get(target, prop, receiver)
				return typeof value === 'function' ? value.bind(target) : value
			}
		})

		try {
			const probeResult = action.visible(arrayProbe, selectAll)
			if (!accessedNonArrayProp) {
				return Boolean(probeResult) ? rows : []
			}
		} catch (err) {
			if (!accessedNonArrayProp) {
				console.error(`[KBulkActions] Error probing visible predicate for "${action.label}":`, err)
				return []
			}
		}
	}

	// Per-row filtering
	return rows.filter(row => {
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
