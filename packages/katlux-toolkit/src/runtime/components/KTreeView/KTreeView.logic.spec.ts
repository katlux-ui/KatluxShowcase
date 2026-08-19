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
})
