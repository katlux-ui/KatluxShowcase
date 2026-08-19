import { describe, it, expect, vi } from 'vitest'
import { useKBulkActionsLogic } from './KBulkActions.logic'

describe('useKBulkActionsLogic Unit Tests', () => {
	it('filters visible bulk actions and executes selected action callback', () => {
		const actionCallback = vi.fn()
		const actions = [
			{ label: 'Delete Selected', action: actionCallback },
			{ label: 'Hidden Action', visible: () => false, action: vi.fn() },
		]

		const selectedRows = [{ id: 1 }, { id: 2 }]
		const { visibleBulkActions, doAction } = useKBulkActionsLogic({
			bulkActions: actions as any,
			selectedRows,
			selectAll: false,
		})

		expect(visibleBulkActions.value.length).toBe(1)
		expect(visibleBulkActions.value[0].label).toBe('Delete Selected')

		doAction(visibleBulkActions.value[0])
		expect(actionCallback).toHaveBeenCalledWith(selectedRows, false)
	})
})
