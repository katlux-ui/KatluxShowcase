import { describe, it, expect } from 'vitest'
import { buildStaticTreeNodes, computeSortedTreeIds, paginateTreeNodes, buildFilteredTreeHierarchy } from '#providers/DataProvider/dataProviderHelpers/treeStructureHelpers'

describe('treeStructureHelpers — branch coverage', () => {
	it('buildStaticTreeNodes handles normal hierarchy, orphan roots, and cycles', () => {
		const nodes = buildStaticTreeNodes(
			[
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' },
				{ id: 3, parentId: 999, name: 'Orphan' },
				{ id: 4, parentId: 5, name: 'CycleA' },
				{ id: 5, parentId: 4, name: 'CycleB' },
			],
			'id',
			'parentId'
		)
		const map = new Map(nodes.map(n => [n.id, n]))
		expect(map.get(1)?.depth).toBe(0)
		expect(map.get(2)?.depth).toBe(1)
		expect(map.get(3)?.parentId).toBeNull()
		expect(map.get(3)?.depth).toBe(0)
		// Cycle nodes are broken and normalized
		expect(map.get(4)?.parentId).toBeNull()
		expect(map.get(4)?.depth).toBe(0)
		expect(map.get(5)?.parentId).toBe(4)
		expect(map.get(5)?.depth).toBe(1)
	})

	it('computeSortedTreeIds handles empty, unsorted, and sorted trees', () => {
		expect(computeSortedTreeIds([], new Map(), [], 'id', { rangeBuckets: {}, resolveValue: (r, f) => r[f] })).toEqual([])

		const nodes = buildStaticTreeNodes(
			[
				{ id: 1, parentId: null, name: 'B' },
				{ id: 2, parentId: null, name: 'A' },
				{ id: 3, parentId: 2, name: 'A-Child' },
			],
			'id',
			'parentId'
		)
		const nodeMap = new Map(nodes.map(n => [n.id, n]))

		const unsorted = computeSortedTreeIds(nodes, nodeMap, [], 'id', {
			rangeBuckets: {},
			resolveValue: (r, f) => r[f],
		})
		expect(unsorted).toEqual([1, 2, 3])

		const sorted = computeSortedTreeIds(nodes, nodeMap, [{ field: 'name', direction: 'asc' }], 'id', {
			rangeBuckets: {},
			resolveValue: (r, f) => r[f],
		})
		expect(sorted).toEqual([2, 3, 1])
	})

	it('paginateTreeNodes and buildFilteredTreeHierarchy cover root/flat pagination and filtered hierarchy', () => {
		const nodes = buildStaticTreeNodes(
			[
				{ id: 1, parentId: null, name: 'R1' },
				{ id: 2, parentId: 1, name: 'C1' },
				{ id: 3, parentId: null, name: 'R2' },
			],
			'id',
			'parentId'
		)
		const nodeMap = new Map(nodes.map(n => [n.id, n]))
		const visible = nodes.map(n => ({ ...n, isExpanded: true }))

		expect(paginateTreeNodes(visible, 0, 1, 'flat' as any, nodeMap).rows).toHaveLength(3)
		expect(paginateTreeNodes(visible, 1, 1, 'root', nodeMap)).toEqual({ rows: [visible[0], visible[1]], rowCount: 2 })
		expect(paginateTreeNodes(visible, 2, 1, 'flat' as any, nodeMap)).toEqual({ rows: [visible[0], visible[1]], rowCount: 3 })

		const filtered = buildFilteredTreeHierarchy(new Set([2]), nodeMap, [1, 2, 3], new Set())
		expect(filtered.map(n => n.id)).toEqual([1, 2])
	})
})

