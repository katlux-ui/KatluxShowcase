import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KTree from '#toolkit/presets/default/components/KTree/KTree.vue'

describe('KTree.vue — branch coverage', () => {
	const global = {
		stubs: {
			KLoader: true,
			KIcon: true,
			KTreeNodeItem: true,
		},
	}

	it('renders virtualScroll=true and virtualScroll=false modes', async () => {
		const dp = new CTreeClientDataProvider()
		await dp.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' },
		])
		await dp.loadPageData()

		const wVirtual = mount(KTree, {
			props: {
				dataProvider: dp,
				visibleRows: [],
				expandedNodes: new Set(),
				toggleNode: () => {},
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 200,
			} as any,
			global,
		})
		expect(wVirtual.find('.k-tree-virtual-container').exists()).toBe(true)

		const wNormal = mount(KTree, {
			props: {
				dataProvider: dp,
				visibleRows: [],
				expandedNodes: new Set(),
				toggleNode: () => {},
				virtualScroll: false,
			} as any,
			global,
		})
		expect(wNormal.find('.KTree').exists()).toBe(true)
	})
})

