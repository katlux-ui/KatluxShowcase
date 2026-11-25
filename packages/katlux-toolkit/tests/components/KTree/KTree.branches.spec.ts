import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import { useKTreeLogic, type KTreeProps } from '../../../src/runtime/components/KTree/KTree.logic'

describe('KTree.logic branch coverage', () => {
	it('handles loading, searchtext, expandedNodes (Set & Array), dataProvider swap, toggleNode, and selectNode', async () => {
		const dp1 = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId'
		} as any)
		await dp1.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' }
		])

		const dp2 = new CTreeClientDataProvider({
			data: [{ id: 10, parentId: null, name: 'Other' }],
			idKey: 'id',
			parentKey: 'parentId'
		} as any)

		const emit = vi.fn()
		const Comp = defineComponent({
			props: {
				dataProvider: { type: Object, required: true },
				loading: { type: Boolean, default: undefined },
				searchtext: String,
				expandedNodes: [Object, Array],
				disabled: Boolean
			},
			setup(props) {
				return useKTreeLogic(props as unknown as KTreeProps, emit as any)
			},
			render() {
				return h('div')
			}
		})

		const wrapper = mount(Comp, {
			props: {
				dataProvider: dp1,
				loading: true,
				searchtext: '',
				expandedNodes: [1],
				disabled: false
			}
		})

		expect(wrapper.vm.loading).toBe(true)
		await wrapper.setProps({ loading: undefined, searchtext: 'Root', expandedNodes: new Set([1, 2]) })
		expect(emit).toHaveBeenCalledWith('update:searchtext', 'Root')

		wrapper.vm.toggleNode(1)
		wrapper.vm.selectNode({ id: 1, name: 'Root' })
		expect(emit).toHaveBeenCalledWith('select', { id: 1, name: 'Root' })

		// Swap dataProvider with searchtext & expandedNodes set
		await wrapper.setProps({ dataProvider: dp2 })
		await wrapper.setProps({ disabled: true })
		wrapper.vm.toggleNode(10)
		wrapper.vm.selectNode({ id: 10 })

		wrapper.unmount()
	})

	it('handles fallback toggleNode and syncProviderExpanded without dp.toggleNode/setExpandedNodes', async () => {
		const mockDp: any = {
			pageData: [],
			setFilter: vi.fn(),
			clearVisibleCache: vi.fn(),
			updatePageData: vi.fn(),
			notify: vi.fn(),
			subscribe: vi.fn(() => () => {})
		}
		const emit = vi.fn()
		const Comp = defineComponent({
			props: {
				dataProvider: { type: Object, required: true },
				expandedNodes: [Object, Array]
			},
			setup(props) {
				return useKTreeLogic(props as unknown as KTreeProps, emit as any)
			},
			render() {
				return h('div')
			}
		})

		const wrapper = mount(Comp, {
			props: { dataProvider: mockDp, expandedNodes: [1] }
		})

		expect(mockDp.clearVisibleCache).toHaveBeenCalled()
		expect(mockDp.updatePageData).toHaveBeenCalled()
		expect(mockDp.notify).toHaveBeenCalled()

		// Toggle add and delete without dp.toggleNode
		wrapper.vm.toggleNode(2)
		expect(wrapper.vm.expandedNodes.has(2)).toBe(true)
		wrapper.vm.toggleNode(2)
		expect(wrapper.vm.expandedNodes.has(2)).toBe(false)

		wrapper.unmount()
	})
})
