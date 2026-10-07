import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKBulkActionsLogic } from './KBulkActions.logic'

function makeBulkAction(label: string, action = vi.fn(), visible?: (rows: any[], all: boolean) => boolean) {
	return { label, action, visible }
}

describe('KBulkActions Logic', () => {
	it('initialises without error', () => {
		const props = { bulkActions: [], selectedRows: [], selectAll: false }
		expect(() => useKBulkActionsLogic(props)).not.toThrow()
	})

	it('visibleBulkActions returns all actions when no visible filter', () => {
		const actions = [makeBulkAction('Delete'), makeBulkAction('Export')]
		const props = { bulkActions: actions, selectedRows: [], selectAll: false }
		const { visibleBulkActions } = useKBulkActionsLogic(props)
		expect(visibleBulkActions.value.length).toBe(2)
	})

	it('visibleBulkActions filters out actions when visible returns false', () => {
		const actions = [
			makeBulkAction('Always visible', vi.fn()),
			makeBulkAction('Hidden', vi.fn(), () => false),
		]
		const props = { bulkActions: actions, selectedRows: [], selectAll: false }
		const { visibleBulkActions } = useKBulkActionsLogic(props)
		expect(visibleBulkActions.value.length).toBe(1)
		expect(visibleBulkActions.value[0].label).toBe('Always visible')
	})

	it('doAction calls the action function with selectedRows, selectAll, and filter', () => {
		const action = vi.fn()
		const rows = [{ id: 1 }, { id: 2 }]
		const filter = { active: true, value: 'test' }
		const props = { bulkActions: [makeBulkAction('Test', action)], selectedRows: rows, selectAll: false, filter }
		const { doAction } = useKBulkActionsLogic(props)
		doAction({ label: 'Test', action })
		expect(action).toHaveBeenCalledWith(rows, false, filter)
	})

	it('doAction is safe when action is undefined', () => {
		const props = { bulkActions: [], selectedRows: [], selectAll: false }
		const { doAction } = useKBulkActionsLogic(props)
		expect(() => doAction({})).not.toThrow()
	})

	it('visibleBulkActions includes action if at least one selected row satisfies row-level visible predicate', () => {
		const action = vi.fn()
		const bulkAction = {
			label: 'Delete Even Only',
			action,
			visible: (row: any) => row.id % 2 === 0
		}
		const props = {
			bulkActions: [bulkAction],
			selectedRows: [{ id: 1 }, { id: 2 }],
			selectAll: false
		}
		const { visibleBulkActions } = useKBulkActionsLogic(props)
		expect(visibleBulkActions.value.length).toBe(1)
	})

	it('visibleBulkActions excludes action if no selected rows satisfy row-level visible predicate', () => {
		const action = vi.fn()
		const bulkAction = {
			label: 'Delete Even Only',
			action,
			visible: (row: any) => row.id % 2 === 0
		}
		const props = {
			bulkActions: [bulkAction],
			selectedRows: [{ id: 1 }, { id: 3 }],
			selectAll: false
		}
		const { visibleBulkActions } = useKBulkActionsLogic(props)
		expect(visibleBulkActions.value.length).toBe(0)
	})

	it('doAction only passes visible rows when visible predicate is defined per row', () => {
		const action = vi.fn()
		const bulkAction = {
			label: 'Delete Even Only',
			action,
			visible: (row: any) => row.id % 2 === 0
		}
		const props = {
			bulkActions: [bulkAction],
			selectedRows: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
			selectAll: false
		}
		const { doAction } = useKBulkActionsLogic(props)
		doAction(bulkAction)
		expect(action).toHaveBeenCalledWith([{ id: 2 }, { id: 4 }], false, undefined)
	})

	it('passes selection context supporting destructuring of isAllSelected, selectedRowKeys, and unselectedRowKeys (BUG-017)', () => {
		let receivedContext: any = null
		const action = vi.fn(({ isAllSelected, selectedRowKeys, unselectedRowKeys, filter, unselectedRows }: any) => {
			receivedContext = { isAllSelected, selectedRowKeys, unselectedRowKeys, filter, unselectedRows }
		})

		const props = {
			bulkActions: [makeBulkAction('Bulk Delete', action)],
			selectedRows: [{ id: 1 }, { id: 2 }],
			selectAll: true,
			unselectedRows: [{ id: 3 }],
			filter: { search: 'test' },
			idKey: 'id'
		}

		const { doAction } = useKBulkActionsLogic(props)
		doAction(props.bulkActions[0])

		expect(action).toHaveBeenCalled()
		expect(receivedContext).toEqual({
			isAllSelected: true,
			selectedRowKeys: [1, 2],
			unselectedRowKeys: [3],
			unselectedRows: [{ id: 3 }],
			filter: { search: 'test' }
		})
	})
})

