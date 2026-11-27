import { describe, it, expect, vi } from 'vitest'
import {
	buildStaticTreeNodes,
	computeSortedTreeIds,
	isTreeNodeVisible,
	paginateTreeNodes,
	buildFilteredTreeHierarchy,
	hydrateTreeNodeRows,
	computeRetainedExpandedNodes,
	mergeUniqueTreeRows
} from '../../services/DataProvider/dataProviderHelpers/treeStructureHelpers'
import type { ITreeNode, ITreeNodeStatic } from '../../services/types'

describe('treeStructureHelpers branch coverage', () => {
	describe('buildStaticTreeNodes', () => {
		it('handles cycles, orphan roots, and null parents', () => {
			const data = [
				{ id: 1, parentId: null },
				{ id: 2, parentId: 1 },
				{ id: 3, parentId: 999 }, // orphan root
				{ id: 4, parentId: 5 }, // mutual cycle 4 <-> 5
				{ id: 5, parentId: 4 }
			]
			const nodes = buildStaticTreeNodes(data, 'id', 'parentId')
			const map = new Map(nodes.map(n => [n.id, n]))
			expect(map.get(1)?.depth).toBe(0)
			expect(map.get(2)?.depth).toBe(1)
			expect(map.get(3)?.parentId).toBeNull()
			expect(map.get(3)?.depth).toBe(0)
			// Cycle nodes should be broken and visited
			expect(map.get(4)?.parentId).toBeNull()
			expect(map.get(5)?.depth).toBe(1)
		})
	})

	describe('computeSortedTreeIds', () => {
		it('returns empty array for empty nodes', () => {
			expect(computeSortedTreeIds([], new Map(), [], 'id', {
				rangeBuckets: undefined,
				resolveValue: (r, f) => r?.[f]
			})).toEqual([])
		})

		it('sorts siblings, handles missing idKey fallback to row.id or nodeByData, and appends unvisited nodes', () => {
			const data = [
				{ customId: 'b', parentId: null, name: 'B' },
				{ customId: 'a', parentId: null, name: 'A' },
				{ customId: 'c', parentId: 'a', name: 'C' }
			]
			const nodes = buildStaticTreeNodes(data, 'customId', 'parentId')
			const nodeMap = new Map(nodes.map(n => [n.id, n]))
			const sorted = computeSortedTreeIds(
				nodes,
				nodeMap,
				[{ field: 'name', direction: 'asc' }],
				'customId',
				{ rangeBuckets: undefined, resolveValue: (r, f) => r?.[f] }
			)
			expect(sorted).toEqual(['a', 'c', 'b'])
		})

		it('handles nodes without sortList', () => {
			const data = [
				{ id: 1, parentId: null },
				{ id: 2, parentId: 1 }
			]
			const nodes = buildStaticTreeNodes(data, 'id', 'parentId')
			const nodeMap = new Map(nodes.map(n => [n.id, n]))
			expect(computeSortedTreeIds(nodes, nodeMap, [], 'id', {
				rangeBuckets: undefined,
				resolveValue: (r, f) => r?.[f]
			})).toEqual([1, 2])
		})
	})

	describe('isTreeNodeVisible', () => {
		it('uses visibilityCache hit, parent cache hit, and ancestor traversal', () => {
			const data = [
				{ id: 1, parentId: null },
				{ id: 2, parentId: 1 },
				{ id: 3, parentId: 2 }
			]
			const nodes = buildStaticTreeNodes(data, 'id', 'parentId')
			const nodeMap = new Map(nodes.map(n => [n.id, n]))
			const cache = new Map<string | number, boolean>()
			const expanded = new Set<string | number>([1])

			// Root is visible and cached
			expect(isTreeNodeVisible(nodeMap.get(1)!, nodeMap, expanded, cache)).toBe(true)
			// Cache hit
			expect(isTreeNodeVisible(nodeMap.get(1)!, nodeMap, expanded, cache)).toBe(true)
			// Parent cache hit (parent 1 is cached true, 1 is expanded)
			expect(isTreeNodeVisible(nodeMap.get(2)!, nodeMap, expanded, cache)).toBe(true)
			// Parent 2 is cached true, but 2 is NOT expanded
			expect(isTreeNodeVisible(nodeMap.get(3)!, nodeMap, expanded, cache)).toBe(false)

			// Without cache, traverses up and stops at unexpanded ancestor
			expect(isTreeNodeVisible(nodeMap.get(3)!, nodeMap, new Set([1]))).toBe(false)
			// With all expanded and no cache
			expect(isTreeNodeVisible(nodeMap.get(3)!, nodeMap, new Set([1, 2]))).toBe(true)
		})

		it('handles cycle in nodeMap and cached false ancestor', () => {
			const n1: ITreeNodeStatic<any> = { id: 1, parentId: 2, depth: 0, hasChildren: true, childIds: [2], data: { id: 1 } }
			const n2: ITreeNodeStatic<any> = { id: 2, parentId: 1, depth: 1, hasChildren: true, childIds: [1], data: { id: 2 } }
			const nodeMap = new Map<string | number, ITreeNodeStatic<any>>([[1, n1], [2, n2]])
			const cache = new Map<string | number, boolean>([[2, false]])
			expect(isTreeNodeVisible(n1, nodeMap, new Set([1, 2]), cache)).toBe(false)

			// Cycle without cache
			expect(isTreeNodeVisible(n1, nodeMap, new Set([1, 2]))).toBe(true)
		})
	})

	describe('paginateTreeNodes', () => {
		const data = [
			{ id: 1, parentId: null },
			{ id: 2, parentId: 1 },
			{ id: 3, parentId: null }
		]
		const staticNodes = buildStaticTreeNodes(data, 'id', 'parentId')
		const nodeMap = new Map(staticNodes.map(n => [n.id, n]))
		const visible: ITreeNode<any>[] = staticNodes.map(n => ({ ...n, isExpanded: true }))

		it('returns all when pageSize <= 0', () => {
			expect(paginateTreeNodes(visible, 0, 1, 'flat' as any, nodeMap)).toEqual({ rows: visible, rowCount: 3 })
		})

		it('paginates by root', () => {
			const res = paginateTreeNodes(visible, 1, 1, 'root', nodeMap)
			expect(res.rowCount).toBe(2)
			expect(res.rows.map(r => r.id)).toEqual([1, 2])
		})

		it('paginates flat', () => {
			const res = paginateTreeNodes(visible, 2, 2, 'flat' as any, nodeMap)
			expect(res.rowCount).toBe(3)
			expect(res.rows.map(r => r.id)).toEqual([3])
		})
	})

	describe('buildFilteredTreeHierarchy', () => {
		it('expands ancestors and descendants of matching nodes', () => {
			const data = [
				{ id: 1, parentId: null },
				{ id: 2, parentId: 1 },
				{ id: 3, parentId: 2 },
				{ id: 4, parentId: null }
			]
			const staticNodes = buildStaticTreeNodes(data, 'id', 'parentId')
			const nodeMap = new Map(staticNodes.map(n => [n.id, n]))
			const res = buildFilteredTreeHierarchy(new Set([2]), nodeMap, [1, 2, 3, 4], new Set())
			expect(res.map(r => r.id)).toEqual([1, 2, 3])
			expect(res.find(r => r.id === 1)?.isExpanded).toBe(true)
			expect(res.find(r => r.id === 2)?.isExpanded).toBe(true)
		})
	})

	describe('hydrateTreeNodeRows', () => {
		it('overlays decrypted data when encryption is enabled', () => {
			const nodes: ITreeNode<any>[] = [
				{ id: 1, parentId: null, depth: 0, hasChildren: false, childIds: [], isExpanded: false, data: { id: 1, name: 'enc' } } as any,
				{ id: 2, parentId: null, depth: 0, hasChildren: false, childIds: [], isExpanded: false, data: { id: 2, name: 'enc2' } } as any
			]
			const decryptedMap = new Map([[2, { id: 2, name: 'dec2' }]])
			const res = hydrateTreeNodeRows(nodes, true, (d) => (d.id === 1 ? { name: 'dec1' } : undefined), decryptedMap)
			expect(res[0].name).toBe('dec1')
			expect(res[1].name).toBe('dec2')

			const plain = hydrateTreeNodeRows(nodes, false, vi.fn(), decryptedMap)
			expect(plain[0].name).toBe('enc')
		})
	})

	describe('computeRetainedExpandedNodes & mergeUniqueTreeRows', () => {
		it('retains valid expanded nodes and adds parents when expandedByDefault is true', () => {
			const data = [
				{ id: 1, parentId: null },
				{ id: 2, parentId: 1 }
			]
			const staticNodes = buildStaticTreeNodes(data, 'id', 'parentId')
			expect(Array.from(computeRetainedExpandedNodes(staticNodes, new Set([1, 999]), false))).toEqual([1])
			expect(Array.from(computeRetainedExpandedNodes(staticNodes, new Set([999]), true))).toEqual([1])
			expect(Array.from(computeRetainedExpandedNodes(staticNodes, new Set(), true, new Set([1])))).toEqual([])
		})

		it('merges unique rows and returns null when no new rows', () => {
			expect(mergeUniqueTreeRows([{ id: 1 }], [{ id: 1 }], 'id')).toBeNull()
			expect(mergeUniqueTreeRows([{ id: 1 }], [{ id: 2 }], 'id')).toEqual([{ id: 1 }, { id: 2 }])
			expect(mergeUniqueTreeRows([], [{ id: 1 }], 'id')).toEqual([{ id: 1 }])
		})
	})
})

