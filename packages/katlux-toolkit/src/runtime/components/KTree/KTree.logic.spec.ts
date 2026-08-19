import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKTreeLogic } from './KTree.logic'

describe('useKTreeLogic Unit Tests', () => {
	it('delegates node toggling to dataProvider', () => {
		const toggleNodeMock = vi.fn()
		const mockProvider = {
			pageData: ref([{ id: 1, name: 'Node 1' }]),
			expandedNodes: ref(new Set()),
			toggleNode: toggleNodeMock,
			filter: ref(null),
		} as any

		const { toggleNode, visibleRows } = useKTreeLogic({ dataProvider: mockProvider })

		expect(visibleRows.value.length).toBe(1)
		toggleNode(1)
		expect(toggleNodeMock).toHaveBeenCalledWith(1)
	})
})
