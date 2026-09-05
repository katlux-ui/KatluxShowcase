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

	it('doAction calls the action function with selectedRows and selectAll', () => {
		const action = vi.fn()
		const rows = [{ id: 1 }, { id: 2 }]
		const props = { bulkActions: [makeBulkAction('Test', action)], selectedRows: rows, selectAll: false }
		const { doAction } = useKBulkActionsLogic(props)
		doAction({ label: 'Test', action })
		expect(action).toHaveBeenCalledWith(rows, false)
	})

	it('doAction is safe when action is undefined', () => {
		const props = { bulkActions: [], selectedRows: [], selectAll: false }
		const { doAction } = useKBulkActionsLogic(props)
		expect(() => doAction({})).not.toThrow()
	})
})
