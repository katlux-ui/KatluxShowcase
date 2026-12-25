import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import {
	extractVirtualRowId,
	getTreeBranchRows,
	getTreeAncestorIds,
	buildSelectionIdSet,
	detectEncryptedCellValue,
	computePageScopedSelectAllRows,
	buildTreeSelectionGraph,
	hasDirectUnloadedChildren,
	createTreeSelectionEvaluator,
} from '#toolkit/composables/virtualDataset/treeSelectionHelpers'
import {
	resolveDomTheadOffset,
	resolveDomItemHeight,
	resolveDomViewportHeight,
	computeNextKeyboardFocusIndex,
} from '#toolkit/composables/virtualDataset/keyboardNavHelpers'

describe('virtualDataset helpers branch coverage', () => {
	describe('treeSelectionHelpers', () => {
		it('extractVirtualRowId resolves idKey, id, _id, and __treeNode.id', () => {
			expect(extractVirtualRowId({ customId: 10 }, 'customId')).toBe(10)
			expect(extractVirtualRowId({ id: 20 }, 'customId')).toBe(20)
			expect(extractVirtualRowId({ _id: 30 }, 'customId')).toBe(30)
			expect(extractVirtualRowId({ __treeNode: { id: 40 } }, 'customId')).toBe(40)
			expect(extractVirtualRowId(null, 'id')).toBeUndefined()
		})

		it('getTreeBranchRows handles non-tree dp, missing rootId, and hierarchical descendants', () => {
			const root = { id: '1', parentId: null }
			expect(getTreeBranchRows(root, null, [], 'id')).toEqual([root])
			expect(getTreeBranchRows(root, {}, [], 'id')).toEqual([root])
			expect(getTreeBranchRows({}, { parentKey: 'parentId' }, [], 'id')).toEqual([{}])

			const rows = [
				{ id: '1', parentId: null },
				{ id: '2', parentId: '1' },
				{ id: '3', __treeNode: { parentId: '2' } },
				{ id: '4', parentId: null },
			]
			const dp = { parentKey: 'parentId', allData: ref(rows) }
			expect(getTreeBranchRows(rows[0], dp, [], 'id').map(r => r.id)).toEqual(['1', '2', '3'])

			// Fallback rows when allData is empty/undefined
			expect(getTreeBranchRows(rows[0], { toggleNode: () => {} }, rows, 'id').map(r => r.id)).toEqual(['1', '2', '3'])
		})

		it('getTreeAncestorIds walks parent chain and handles non-tree dp', () => {
			expect(getTreeAncestorIds({ id: '1' }, null, [], 'id')).toEqual([])
			const rows = [
				{ id: '1', parentId: null },
				{ id: '2', parentId: '1' },
				{ id: '3', parentId: '2' },
			]
			const dp = { parentKey: 'parentId', allData: ref(rows) }
			expect(getTreeAncestorIds(rows[2], dp, [], 'id')).toEqual(['2', '1'])
		})

		it('buildSelectionIdSet handles undefined and mixed rows', () => {
			expect(buildSelectionIdSet(undefined, 'id').size).toBe(0)
			const r1 = { id: 1 }
			const r2 = { _id: 2 }
			const set = buildSelectionIdSet([r1, r2, 'raw'], 'customId')
			expect(set.has(1)).toBe(true)
			expect(set.has(r1)).toBe(true)
			expect(set.has(2)).toBe(true)
			expect(set.has('raw')).toBe(true)
		})

		it('detectEncryptedCellValue handles primitives, __encrypted, cipherProvider, and fallback', () => {
			expect(detectEncryptedCellValue(null, null)).toBe(false)
			expect(detectEncryptedCellValue('plain', null)).toBe(false)
			expect(detectEncryptedCellValue({ __encrypted: true }, null)).toBe(true)
			expect(
				detectEncryptedCellValue({ v: 1 }, { cipherProvider: { isEncrypted: () => true } })
			).toBe(true)
			expect(detectEncryptedCellValue({ v: 1 }, {})).toBe(false)
		})

		it('computePageScopedSelectAllRows handles select-all and unselect-all', () => {
			const items = [{ id: 1 }, { id: 2 }]
			const dp = {}
			const added = computePageScopedSelectAllRows(items, [{ id: 3 }], new Set([3]), dp, 'id', false)
			expect(added.map(r => r.id)).toEqual([3, 1, 2])

			const removed = computePageScopedSelectAllRows(items, [{ id: 1 }, { id: 3 }], new Set([1, 3]), dp, 'id', true)
			expect(removed.map(r => r.id)).toEqual([3])
		})

		it('falls back from empty allData array on server tree providers and detects unloaded children', () => {
			const serverRows = [
				{ id: 1, parentId: null, __treeNode: { id: 1, parentId: null, depth: 0, hasChildren: true, isExpanded: false } },
				{ id: 2, parentId: null, __treeNode: { id: 2, parentId: null, depth: 0, hasChildren: true, isExpanded: true } },
				{ id: 3, parentId: 2, __treeNode: { id: 3, parentId: 2, depth: 1, hasChildren: false, isExpanded: false } },
				{ id: 4, parentId: null, __treeNode: { id: 4, parentId: null, depth: 0, hasChildren: false, isExpanded: false } },
			]
			const serverDp = { parentKey: 'parentId', allData: [], rowCount: 10, toggleNode: () => {} }
			const graph = buildTreeSelectionGraph(serverDp, serverRows, 'id')

			expect(graph.hasAllData).toBe(false)
			expect(getTreeBranchRows(serverRows[1], serverDp, serverRows, 'id', graph).map(r => r.id)).toEqual([2, 3])
			// Node 1 is collapsed with hasChildren=true and 0 loaded children -> unloaded
			expect(hasDirectUnloadedChildren(serverRows[0], graph, serverDp)).toBe(true)
			// Node 2's DFS subtree ended cleanly at Node 4 (depth 0 <= 0) -> no unloaded children
			expect(hasDirectUnloadedChildren(serverRows[1], graph, serverDp)).toBe(false)
			// Node 4 is a leaf -> no unloaded children
			expect(hasDirectUnloadedChildren(serverRows[3], graph, serverDp)).toBe(false)

			// childIds and childCount metadata checks
			const partialRows = [
				{ id: 10, parentId: null, __treeNode: { id: 10, parentId: null, depth: 0, hasChildren: true, childIds: [11, 12], isExpanded: true } },
				{ id: 11, parentId: 10, __treeNode: { id: 11, parentId: 10, depth: 1, hasChildren: false, isExpanded: false } },
				{ id: 20, parentId: null, childCount: 2, hasChildren: true },
				{ id: 21, parentId: 20 },
			]
			const partialGraph = buildTreeSelectionGraph({ parentKey: 'parentId', allData: [] }, partialRows, 'id')
			expect(hasDirectUnloadedChildren(partialRows[0], partialGraph, serverDp)).toBe(true)
			expect(hasDirectUnloadedChildren(partialRows[2], partialGraph, serverDp)).toBe(true)

			// Cycle safety in createTreeSelectionEvaluator
			const cyclicRows = [
				{ id: 100, parentId: 101 },
				{ id: 101, parentId: 100 },
				{ id: 102, parentId: 101 },
			]
			const cyclicDp = { parentKey: 'parentId', allData: ref(cyclicRows) }
			const cyclicGraph = buildTreeSelectionGraph(cyclicDp, cyclicRows, 'id')
			const evalFn = createTreeSelectionEvaluator({
				graph: cyclicGraph,
				dp: cyclicDp,
				selectAllActive: false,
				selectedRowIds: new Set([100]),
				unselectedRowIds: new Set(),
			})
			expect(evalFn(cyclicRows[0])).toEqual({ selected: true, indeterminate: false })
			expect(evalFn(cyclicRows[1])).toEqual({ selected: false, indeterminate: true })

			// Partially loaded parent with directSelected and an unselected loaded child reports indeterminate
			const partialEval = createTreeSelectionEvaluator({
				graph: partialGraph,
				dp: serverDp,
				selectAllActive: false,
				selectedRowIds: new Set([10]),
				unselectedRowIds: new Set(),
			})
			expect(partialEval(partialRows[0])).toEqual({ selected: false, indeterminate: true })
		})
	})

	describe('keyboardNavHelpers', () => {
		it('resolveDomTheadOffset, resolveDomItemHeight, and resolveDomViewportHeight', () => {
			expect(resolveDomTheadOffset(null, 32)).toBe(32)
			const mockTheadContainer = {
				querySelector: vi.fn().mockReturnValue({ offsetHeight: 48 }),
			} as any
			expect(resolveDomTheadOffset(mockTheadContainer, 32)).toBe(48)

			expect(resolveDomItemHeight(null, () => 50)).toBe(40)
			expect(resolveDomItemHeight(null, 55)).toBe(55)
			expect(resolveDomItemHeight(null, undefined)).toBe(40)
			const mockRowContainer = {
				querySelector: vi.fn().mockReturnValue({ offsetHeight: 64 }),
			} as any
			expect(resolveDomItemHeight(mockRowContainer, 40)).toBe(64)

			expect(resolveDomViewportHeight({ clientHeight: 300 } as any, 200, 100)).toBe(300)
			expect(resolveDomViewportHeight(null, 200, 100)).toBe(200)
			expect(resolveDomViewportHeight(null, 0, 100)).toBe(100)
			expect(resolveDomViewportHeight(null, 0, undefined)).toBe(500)
		})

		it('computeNextKeyboardFocusIndex handles all keys and in-view/out-of-view', () => {
			const base = { currentFocus: 2, total: 10, firstInView: 1, lastInView: 5, pageStep: 4 }
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'ArrowDown' })?.nextIndex).toBe(3)
			expect(computeNextKeyboardFocusIndex({ ...base, currentFocus: 8, key: 'ArrowDown' })?.nextIndex).toBe(1)
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'ArrowUp' })?.nextIndex).toBe(1)
			expect(computeNextKeyboardFocusIndex({ ...base, currentFocus: 8, key: 'ArrowUp' })?.nextIndex).toBe(5)
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'PageDown' })?.nextIndex).toBe(6)
			expect(computeNextKeyboardFocusIndex({ ...base, currentFocus: 8, key: 'PageDown' })?.nextIndex).toBe(5)
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'PageUp' })?.nextIndex).toBe(0)
			expect(computeNextKeyboardFocusIndex({ ...base, currentFocus: 8, key: 'PageUp' })?.nextIndex).toBe(1)
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'Home' })).toEqual({ nextIndex: 0, scrollMode: 'home' })
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'End' })).toEqual({ nextIndex: 9, scrollMode: 'end' })
			expect(computeNextKeyboardFocusIndex({ ...base, key: 'Enter' })).toBeNull()
		})
	})
})
