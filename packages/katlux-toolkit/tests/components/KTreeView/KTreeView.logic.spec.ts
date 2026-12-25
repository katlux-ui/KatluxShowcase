import { describe, it, expect, vi } from 'vitest'
import { useKTreeViewLogic } from '#toolkit/components/KTreeView/KTreeView.logic'

describe('useKTreeViewLogic Unit Tests', () => {
	it('manages row selection and selectAll toggle state', () => {
		const mockProvider = {
			pageData: [{ id: 10, name: 'Root' }, { id: 11, name: 'Child' }],
			expandedNodes: new Set(),
		} as any

		const { selectedRows, toggleRowSelection, isRowSelected, toggleSelectAll, selectAll } = useKTreeViewLogic({
			dataProvider: mockProvider,
			columns: [],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
		})

		toggleRowSelection({ id: 10, name: 'Root' })
		expect(isRowSelected({ id: 10 })).toBe(true)

		toggleSelectAll()
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(2)
	})

	describe('BUG-045: selectAllScope & unselectedRows in TreeView', () => {
		it('manages dataset mode selectAll and unselectedRows tracking', () => {
			const mockProvider = {
				pageData: [{ id: 10, name: 'Root' }, { id: 11, name: 'Child' }],
				expandedNodes: new Set(),
			} as any

			const { selectedRows, toggleRowSelection, isRowSelected, toggleSelectAll, selectAll, unselectedRows, selectAllScope } = useKTreeViewLogic({
				dataProvider: mockProvider,
				columns: [],
				treeColumnIndex: 0,
				parentKey: 'parentId',
				idKey: 'id',
				selectAllScope: 'dataset'
			})

			expect(selectAllScope.value).toBe('dataset')

			toggleSelectAll()
			expect(selectAll.value).toBe(true)
			expect(selectedRows.value.length).toBe(0)
			expect(unselectedRows.value.length).toBe(0)

			// When all are selected, all rows report as selected
			expect(isRowSelected({ id: 10 })).toBe(true)
			expect(isRowSelected({ id: 11 })).toBe(true)

			// Deselect row 10 -> tracked in unselectedRows
			toggleRowSelection({ id: 10, name: 'Root' })
			expect(unselectedRows.value.length).toBe(1)
			expect(unselectedRows.value[0].id).toBe(10)
			expect(isRowSelected({ id: 10 })).toBe(false)
			expect(isRowSelected({ id: 11 })).toBe(true)

			// Re-select row 10 -> removed from unselectedRows
			toggleRowSelection({ id: 10, name: 'Root' })
			expect(unselectedRows.value.length).toBe(0)
			expect(isRowSelected({ id: 10 })).toBe(true)
		})

		it('overrides selectAllScope to "dataset" and warns when virtualScroll is true with selectAllScope="page"', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const mockProvider = {
				pageData: [],
				expandedNodes: new Set(),
			} as any

			const { selectAllScope } = useKTreeViewLogic({
				dataProvider: mockProvider,
				columns: [],
				treeColumnIndex: 0,
				parentKey: 'parentId',
				idKey: 'id',
				virtualScroll: true,
				selectAllScope: 'page'
			})

			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('[KTreeView] virtualScroll is enabled with selectAllScope="page"')
			)
			expect(selectAllScope.value).toBe('dataset')
			warnSpy.mockRestore()
		})
	})

	it('computes isRowIndeterminate and cascades symmetrically in page mode', () => {
		const rows = [
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child A' },
			{ id: 3, parentId: 1, name: 'Child B' },
		]
		const mockProvider = {
			parentKey: 'parentId',
			allData: rows,
			pageData: rows,
			expandedNodes: new Set([1]),
		} as any

		const { toggleRowSelection, isRowSelected, isRowIndeterminate } = useKTreeViewLogic({
			dataProvider: mockProvider,
			columns: [],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			selectAllScope: 'page',
		})

		toggleRowSelection(rows[1])
		expect(isRowSelected(rows[1])).toBe(true)
		expect(isRowSelected(rows[0])).toBe(false)
		expect(isRowIndeterminate(rows[0])).toBe(true)

		toggleRowSelection(rows[2])
		expect(isRowSelected(rows[0])).toBe(true)
		expect(isRowIndeterminate(rows[0])).toBe(false)

		toggleRowSelection(rows[1])
		expect(isRowSelected(rows[0])).toBe(false)
		expect(isRowIndeterminate(rows[0])).toBe(true)
	})
})
