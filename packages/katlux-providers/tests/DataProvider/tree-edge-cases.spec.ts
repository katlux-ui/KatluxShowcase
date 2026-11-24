import { describe, it, expect, vi } from 'vitest'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { CAPITreeServerDataProvider } from '../../services/DataProvider/CAPITreeServerDataProvider'

describe('Tree Providers — Edge Cases & Lifecycle (Issues 9 & 10)', () => {
	describe('Tree Delete with custom idKey (Issue 9)', () => {
		it('CAPITreeClientDataProvider deletes items matching custom idKey and sends correct IDs in body', async () => {
			const provider = new CAPITreeClientDataProvider({ idKey: 'nodeCode' })
			provider.setData([
				{ nodeCode: 'A1', parentId: null, name: 'Node A1' },
				{ nodeCode: 'B1', parentId: 'A1', name: 'Node B1' },
				{ nodeCode: 'C1', parentId: null, name: 'Node C1' }
			])

			let capturedBody: any = null
			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options?: any) => {
				capturedBody = options?.body
				return { success: true }
			})

			provider.setAPIUrl('https://api.example.com/tree')
			provider.refreshOnMutation = false // Local deletion test

			await provider.delete([{ nodeCode: 'B1', name: 'Node B1' }])

			// Must send { id: ['B1'] }, not { id: [undefined] }
			expect(capturedBody).toEqual({ id: ['B1'] })
			// Locally removed
			expect(provider.allData.map(n => n.nodeCode)).toEqual(['A1', 'C1'])
		})

		it('CAPITreeServerDataProvider passes correct IDs to delete request with custom idKey', async () => {
			const provider = new CAPITreeServerDataProvider({ idKey: 'uuid' })
			provider.setAPIUrl('https://api.example.com/tree')
			provider.refreshOnMutation = false

			let capturedBody: any = null
			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options?: any) => {
				capturedBody = options?.body
				return { success: true }
			})

			await provider.delete([{ uuid: '123-abc', label: 'Item 1' }])

			expect(capturedBody).toEqual({ id: ['123-abc'] })
		})
	})

	describe('Tree Expand / Collapse when expandedByDefault: true (Issue 9)', () => {
		it('expandAll() and collapseAll() work in correct direction when expandedByDefault is true', () => {
			const data = [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child 1' },
				{ id: 3, parentId: 2, name: 'Grandchild 1' }
			]

			const provider = new CTreeClientDataProvider({ expandedByDefault: true })
			provider.setData(data)

			// Initial state: nodes are expanded by default
			const initialRows = provider.visibleRows
			expect(initialRows.length).toBe(3)
			expect(initialRows[0].isExpanded).toBe(true)
			expect(initialRows[1].isExpanded).toBe(true)

			// collapseAll() must collapse nodes, NOT expand them!
			provider.collapseAll()
			const collapsedRows = provider.visibleRows
			// When collapsed, only root is visible
			expect(collapsedRows.length).toBe(1)
			expect(collapsedRows[0].id).toBe(1)
			expect(collapsedRows[0].isExpanded).toBe(false)

			// expandAll() must expand all nodes again
			provider.expandAll()
			const reExpandedRows = provider.visibleRows
			expect(reExpandedRows.length).toBe(3)
			expect(reExpandedRows[0].isExpanded).toBe(true)

			// collapse(1) must collapse node 1 specifically
			provider.collapse(1)
			expect(provider.visibleRows.length).toBe(1)
			expect(provider.getNode(1)?.isExpanded).toBe(false)

			// expand(1) must re-expand node 1
			provider.expand(1)
			expect(provider.getNode(1)?.isExpanded).toBe(true)
		})
	})

	describe('Orphan & Cyclic Nodes (Issue 10)', () => {
		it('renders orphan nodes (missing parentId) at root level and reports correct rowCount', () => {
			const data = [
				{ id: 1, parentId: null, name: 'Normal Root' },
				{ id: 2, parentId: 1, name: 'Child of Root' },
				{ id: 99, parentId: 888, name: 'Orphan Node (Parent 888 missing)' }
			]

			const provider = new CTreeClientDataProvider()
			provider.setData(data)

			// All 3 items should be accounted for in treeNodes
			expect(provider.treeNodes.length).toBe(3)

			// Initially, collapsed roots are visible: normal root (1) and orphan root (99)
			const rows = provider.visibleRows
			expect(rows.length).toBe(2)
			const ids = rows.map(r => r.id)
			expect(ids).toContain(1)
			expect(ids).toContain(99)

			// When expanded, all 3 nodes (including child 2) are visible
			provider.expandAll()
			expect(provider.visibleRows.length).toBe(3)
			expect(provider.rowCount).toBe(3)
		})

		it('handles cyclic node relationships without stack overflow or vanishing data', () => {
			// A points to B, B points to A (cyclic dependency)
			const cyclicData = [
				{ id: 10, parentId: 20, name: 'Cyclic Node A' },
				{ id: 20, parentId: 10, name: 'Cyclic Node B' }
			]

			const provider = new CTreeClientDataProvider()
			// Must not throw "Maximum call stack size exceeded"
			expect(() => provider.setData(cyclicData)).not.toThrow()

			expect(provider.treeNodes.length).toBe(2)
			expect(provider.visibleRows.length).toBeGreaterThan(0)

			// When expanded, both nodes are visible without infinite loop
			provider.expandAll()
			expect(provider.visibleRows.length).toBe(2)
			expect(provider.rowCount).toBe(2)
		})
		it('resets initialLoad to false after setData and loadPageData', async () => {
			const provider = new CTreeClientDataProvider()
			expect(provider.initialLoad).toBe(true)

			provider.setData([
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			])

			expect(provider.initialLoad).toBe(false)
			expect(provider.loading).toBe(false)

			await provider.loadPageData()
			expect(provider.initialLoad).toBe(false)
			expect(provider.loading).toBe(false)
		})
	})
})
