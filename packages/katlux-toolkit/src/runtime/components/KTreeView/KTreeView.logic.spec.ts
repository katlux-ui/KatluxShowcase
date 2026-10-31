import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKTreeViewLogic } from './KTreeView.logic'

describe('useKTreeViewLogic Unit Tests', () => {
	it('manages row selection and selectAll toggle state', () => {
		const mockProvider = {
			pageData: ref([{ id: 10, name: 'Root' }, { id: 11, name: 'Child' }]),
			expandedNodes: ref(new Set()),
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
				pageData: ref([{ id: 10, name: 'Root' }, { id: 11, name: 'Child' }]),
				expandedNodes: ref(new Set()),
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
				pageData: ref([]),
				expandedNodes: ref(new Set()),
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
})
