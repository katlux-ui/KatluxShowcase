import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import type { IDataFilter } from '@katlux/providers'
import { EDataFilterOperator } from '@katlux/providers'
import { useKBulkActionsLogic } from '#toolkit/components/KBulkActions/KBulkActions.logic'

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
		const filter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: { status: 'test' },
			active: true
		}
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

		const filter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: { search: 'test' },
			active: true
		}
		const props = {
			bulkActions: [makeBulkAction('Bulk Delete', action)],
			selectedRows: [{ id: 1 }, { id: 2 }],
			selectAll: true,
			unselectedRows: [{ id: 3 }],
			filter,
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
			filter
		})
	})

	describe('BUG-045: Dataset Scope Select All Contract & Dev Warning', () => {
		it('executes action in selectAll mode passing isAllSelected, unselectedRows, and filter', () => {
			let receivedPayload: any = null
			let receivedSelectAll: any = null
			let receivedFilter: any = null
			const actionFn = vi.fn((items, selectAll, filter) => {
				receivedPayload = items
				receivedSelectAll = selectAll
				receivedFilter = filter
			})

			const bulkAction = makeBulkAction('Delete All', actionFn)

			const filter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { status: 'active' },
				active: true
			}
			const props = {
				bulkActions: [bulkAction],
				selectedRows: [],
				selectAll: true,
				unselectedRows: [{ id: 2, name: 'Row 2' }],
				filter,
				idKey: 'id'
			}

			const { doAction } = useKBulkActionsLogic(props)
			doAction(bulkAction)

			expect(actionFn).toHaveBeenCalled()
			expect(receivedSelectAll).toBe(true)
			expect(receivedFilter).toEqual(filter)
			expect(receivedPayload).toEqual([])
			expect(receivedPayload.isAllSelected).toBe(true)
			expect(receivedPayload.unselectedRows).toEqual([{ id: 2, name: 'Row 2' }])
			expect(receivedPayload.unselectedRowKeys).toEqual([2])
			expect(receivedPayload.filter).toEqual(filter)
		})

		it('warns when action executes with empty array in dataset selectAll mode', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const actionFn = vi.fn()
			const bulkAction = makeBulkAction('Delete All', actionFn)

			const props = {
				bulkActions: [bulkAction],
				selectedRows: [],
				selectAll: true,
				unselectedRows: [],
				idKey: 'id'
			}

			const { doAction } = useKBulkActionsLogic(props)
			doAction(bulkAction)

			expect(warnSpy).not.toHaveBeenCalled()
			expect(actionFn).toHaveBeenCalledWith(expect.any(Array), true, undefined)
			warnSpy.mockRestore()
		})

		it('does not warn when selectedRows contains items', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const actionFn = vi.fn()
			const bulkAction = makeBulkAction('Delete Selected', actionFn)

			const props = {
				bulkActions: [bulkAction],
				selectedRows: [{ id: 1, name: 'Item 1' }],
				selectAll: false,
				unselectedRows: [],
				idKey: 'id'
			}

			const { doAction } = useKBulkActionsLogic(props)
			doAction(bulkAction)

			expect(warnSpy).not.toHaveBeenCalled()
			expect(actionFn).toHaveBeenCalledWith([{ id: 1, name: 'Item 1' }], false, undefined)
			warnSpy.mockRestore()
		})

		it('reuses prop-passed dataProvider instance when provided', () => {
			const customProvider = {
				setData: vi.fn()
			} as any

			const { dp } = useKBulkActionsLogic({
				bulkActions: [makeBulkAction('Export')],
				selectedRows: [],
				selectAll: false,
				dataProvider: customProvider
			})

			expect(dp).toBe(customProvider)
			expect(customProvider.setData).toHaveBeenCalled()
		})

		it('executes dataset-scoped selectAll with resolved in-memory rows and preserves unselectedRows/filter metadata without warning (BUG-110)', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const actionFn = vi.fn()
			const filter: IDataFilter = { active: true, conditions: [] } as any
			const resolvedRows = [{ id: 1, name: 'A' }, { id: 3, name: 'C' }]
			const unselectedRows = [{ id: 2, name: 'B' }]

			const { doAction } = useKBulkActionsLogic({
				bulkActions: [makeBulkAction('Archive', actionFn)],
				selectedRows: resolvedRows,
				selectAll: true,
				unselectedRows,
				filter
			})

			doAction({ label: 'Archive', action: actionFn })

			expect(warnSpy).not.toHaveBeenCalled()
			expect(actionFn).toHaveBeenCalledTimes(1)
			const [payload, isAll, passedFilter] = actionFn.mock.calls[0]
			expect(payload).toEqual(resolvedRows)
			expect(payload.isAllSelected).toBe(true)
			expect(payload.unselectedRows).toEqual(unselectedRows)
			expect(payload.unselectedRowKeys).toEqual([2])
			expect(payload.filter).toBe(filter)
			expect(isAll).toBe(true)
			expect(passedFilter).toBe(filter)
			warnSpy.mockRestore()
		})

		it('executes server-backed dataset-scoped selectAll with empty selectedRows cleanly without console.warn (BUG-110)', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const actionFn = vi.fn()
			const filter: IDataFilter = { active: true, conditions: [] } as any

			const { doAction } = useKBulkActionsLogic({
				bulkActions: [makeBulkAction('Delete All', actionFn)],
				selectedRows: [],
				selectAll: true,
				unselectedRows: [{ id: 5 }],
				totalCount: 500,
				filter
			})

			doAction({ label: 'Delete All', action: actionFn })

			expect(warnSpy).not.toHaveBeenCalled()
			expect(actionFn).toHaveBeenCalledTimes(1)
			const [payload, isAll, passedFilter] = actionFn.mock.calls[0]
			expect(payload).toEqual([])
			expect(payload.isAllSelected).toBe(true)
			expect(payload.unselectedRowKeys).toEqual([5])
			expect(payload.filter).toBe(filter)
			expect(isAll).toBe(true)
			expect(passedFilter).toBe(filter)
			warnSpy.mockRestore()
		})
	})

	describe('Dataset-wide selection resolution and idKey extraction', () => {
		it('resolves non-excluded datasetRows and extracts selectedRowKeys/unselectedRowKeys using custom idKey', () => {
			const actionFn = vi.fn()
			const datasetRows = [
				{ uid: 'u-1', name: 'Alice', active: true },
				{ uid: 'u-2', name: 'Bob', active: false },
				{ uid: 'u-3', name: 'Charlie', active: true }
			]
			const unselectedRows = [{ uid: 'u-2', name: 'Bob', active: false }]

			const { doAction } = useKBulkActionsLogic({
				bulkActions: [makeBulkAction('Export', actionFn)],
				selectedRows: [],
				selectAll: true,
				unselectedRows,
				datasetRows,
				idKey: 'uid'
			})

			doAction({ label: 'Export', action: actionFn })

			expect(actionFn).toHaveBeenCalledTimes(1)
			const [payload, isAll] = actionFn.mock.calls[0]
			expect(isAll).toBe(true)
			expect(payload).toEqual([datasetRows[0], datasetRows[2]])
			expect(payload.isAllSelected).toBe(true)
			expect(payload.selectedRows).toEqual([datasetRows[0], datasetRows[2]])
			expect(payload.selectedRowKeys).toEqual(['u-1', 'u-3'])
			expect(payload.unselectedRowKeys).toEqual(['u-2'])
		})

		it('evaluates per-row and bulk visible predicates against resolved datasetRows in selectAll mode', () => {
			const activeFn = vi.fn()
			const hiddenBulkFn = vi.fn()
			const datasetRows = [
				{ uid: 'a', active: true },
				{ uid: 'b', active: false },
				{ uid: 'c', active: true }
			]

			const { visibleBulkActions, doAction } = useKBulkActionsLogic({
				bulkActions: [
					{ label: 'Active Only', action: activeFn, visible: (row: any) => row.active === true },
					{ label: 'Never', action: hiddenBulkFn, visible: (_rows: any[], _all: boolean) => false }
				],
				selectedRows: [],
				selectAll: true,
				unselectedRows: [{ uid: 'c', active: true }],
				datasetRows,
				idKey: 'uid'
			})

			expect(visibleBulkActions.value.map(a => a.label)).toEqual(['Active Only'])
			doAction(visibleBulkActions.value[0])

			expect(activeFn).toHaveBeenCalledTimes(1)
			const [payload] = activeFn.mock.calls[0]
			expect(payload).toEqual([{ uid: 'a', active: true }])
			expect(payload.selectedRowKeys).toEqual(['a', 'b'])
		})

		it('skips skeleton and error placeholder rows when resolving datasetRows in selectAll mode', () => {
			const actionFn = vi.fn()
			const datasetRows = [
				{ uid: 1, name: 'Valid' },
				{ __skeleton: true, __encrypted: true },
				{ __error: true, error: new Error('timeout') }
			]

			const { doAction } = useKBulkActionsLogic({
				bulkActions: [makeBulkAction('Process', actionFn)],
				selectedRows: [],
				selectAll: true,
				datasetRows,
				idKey: 'uid'
			})

			doAction({ label: 'Process', action: actionFn })

			const [payload] = actionFn.mock.calls[0]
			expect(payload).toEqual([{ uid: 1, name: 'Valid' }])
			expect(payload.selectedRowKeys).toEqual([1])
		})
	})
})

