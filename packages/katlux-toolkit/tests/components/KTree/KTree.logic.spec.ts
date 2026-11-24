import { describe, it, expect, vi } from 'vitest'
import { useKTreeLogic } from '#toolkit/components/KTree/KTree.logic'

describe('useKTreeLogic Unit Tests', () => {
	it('delegates node toggling to dataProvider', () => {
		const toggleNodeMock = vi.fn()
		const mockProvider = {
			pageData: [{ id: 1, name: 'Node 1' }],
			expandedNodes: new Set(),
			toggleNode: toggleNodeMock,
			filter: null,
		} as any

		const { toggleNode, visibleRows } = useKTreeLogic({ dataProvider: mockProvider })

		expect(visibleRows.value.length).toBe(1)
		toggleNode(1)
		expect(toggleNodeMock).toHaveBeenCalledWith(1)
	})

	it('safely accesses tree nodes with __treeNode metadata and depth', () => {
		const mockTreeRow = {
			id: 10,
			name: 'Child Node',
			parentId: 1,
			depth: 1,
			hasChildren: false,
			isExpanded: false,
			__treeNode: {
				data: { id: 10, name: 'Child Node' },
				id: 10,
				parentId: 1,
				depth: 1,
				hasChildren: false,
				isExpanded: false,
			}
		}

		const mockProvider = {
			pageData: [mockTreeRow],
			expandedNodes: new Set([1]),
			toggleNode: vi.fn(),
			filter: null,
		} as any

		const { visibleRows } = useKTreeLogic({ dataProvider: mockProvider })

		expect(visibleRows.value.length).toBe(1)
		const row = visibleRows.value[0]
		expect(row.__treeNode).toBeDefined()
		expect(row.__treeNode?.depth).toBe(1)
		expect(row.__treeNode?.hasChildren).toBe(false)
		expect(row.__treeNode?.isExpanded).toBe(false)
	})

	it('handles non-tree or flat providers without throwing errors', () => {
		const flatProvider = {
			pageData: [{ id: 99, name: 'Flat Item' }],
			filter: null,
		} as any

		const { toggleNode, visibleRows } = useKTreeLogic({ dataProvider: flatProvider })

		expect(visibleRows.value.length).toBe(1)
		expect(visibleRows.value[0].__treeNode).toBeUndefined()
		// Calling toggleNode when not implemented should safely log warning without throwing
		expect(() => toggleNode(99)).not.toThrow()
	})

	it('emits both select and node-click when a node is selected', () => {
		const emitMock = vi.fn()
		const selectedNode = { id: 5, name: 'Target Node' }
		const mockProvider = {
			pageData: [selectedNode],
			expandedNodes: new Set(),
			toggleNode: vi.fn(),
			filter: null,
		} as any

		const { selectNode } = useKTreeLogic(
			{ dataProvider: mockProvider, selectable: true },
			emitMock as any
		)

		selectNode(selectedNode)

		expect(emitMock).toHaveBeenCalledWith('select', selectedNode)
		expect(emitMock).toHaveBeenCalledWith('node-click', selectedNode)
		expect(emitMock).toHaveBeenCalledWith('update:modelValue', selectedNode)
		expect(emitMock).toHaveBeenCalledWith('update:selectedNode', selectedNode)
	})

	it('delegates expanded nodes syncing to setExpandedNodes without accessing _allVisibleRowsCache', () => {
		const setExpandedNodesMock = vi.fn()
		const mockProvider = {
			pageData: [],
			expandedNodes: new Set([1]),
			setExpandedNodes: setExpandedNodesMock,
			filter: null
		} as any

		useKTreeLogic({ dataProvider: mockProvider, expandedNodes: new Set([1, 2]) })

		expect(setExpandedNodesMock).toHaveBeenCalledWith(new Set([1, 2]))
	})
})
