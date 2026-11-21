import { describe, it, expect } from 'vitest'
import { effectScope } from 'vue'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services'
import { useKTreeViewLogic } from '../../packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.logic'

describe('KTreeView Component & Provider Integration Tests (DEBT-005)', () => {
	const createSampleTreeData = () => [
		{ id: 1, parentId: null, name: 'Documents' },
		{ id: 2, parentId: 1, name: 'Work' },
		{ id: 3, parentId: 2, name: 'Project-A.pdf' },
		{ id: 4, parentId: 1, name: 'Personal' },
		{ id: 5, parentId: 4, name: 'Resume.docx' },
		{ id: 6, parentId: null, name: 'Pictures' },
		{ id: 7, parentId: 6, name: 'Vacation.jpg' },
	]

	it('renders only root nodes when expandedByDefault is false', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// Only Documents (1) and Pictures (6) are visible
		expect(visibleRows.value.length).toBe(2)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 6])
		scope.stop()
	})

	it('expands child nodes when parent node is toggled', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows, toggleNode } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// Toggle Documents (1)
		toggleNode(1)

		// Now Documents (1), Work (2), Personal (4), Pictures (6) should be visible
		expect(visibleRows.value.length).toBe(4)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 2, 4, 6])

		// Toggle Work (2)
		toggleNode(2)
		expect(visibleRows.value.length).toBe(5)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 2, 3, 4, 6])
	})

	it('hides all descendant nodes when an ancestor node is collapsed', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows, toggleNode } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// All 7 nodes initially visible
		expect(visibleRows.value.length).toBe(7)

		// Collapse Documents (1)
		toggleNode(1)

		// Nodes 2, 3, 4, 5 should be hidden; only Documents (1) and Pictures branch (6, 7) remain
		expect(visibleRows.value.length).toBe(3)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 6, 7])
	})

	it('manages row selection and selectAll toggle correctly', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { selectedRows, toggleRowSelection, isRowSelected, toggleSelectAll, selectAll, visibleRows } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			bulkActions: [{ action: () => {}, label: 'Delete' }]
		}))!

		const rootItem = visibleRows.value[0]
		toggleRowSelection(rootItem)
		expect(isRowSelected(rootItem)).toBe(true)
		expect(selectedRows.value.length).toBe(5)

		// Deselect
		toggleRowSelection(rootItem)
		expect(isRowSelected(rootItem)).toBe(false)
		expect(selectedRows.value.length).toBe(0)

		// Select all visible (includes collapsed descendants across both branches)
		toggleSelectAll()
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(7)

		// Deselect all
		toggleSelectAll()
		expect(selectAll.value).toBe(false)
		expect(selectedRows.value.length).toBe(0)
	})
})
