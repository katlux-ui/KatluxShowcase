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
		expect(Array.from(wrapper.vm.expandedNodes)).toEqual([1])

		await wrapper.setProps({ loading: undefined, searchtext: 'Root', expandedNodes: new Set([1, 2]) })
		expect(wrapper.vm.loading).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:searchtext', 'Root')
		expect(dp1.filter).toEqual(expect.objectContaining({
			field: { name: 'Root' },
			active: true
		}))
		expect(Array.from(wrapper.vm.expandedNodes)).toEqual([1, 2])

		// toggleNode collapses node 1 and emits node-toggle + update:expandedNodes (Set)
		wrapper.vm.toggleNode(1)
		expect(wrapper.vm.expandedNodes.has(1)).toBe(false)
		expect(wrapper.vm.expandedNodes.has(2)).toBe(true)
		expect(emit).toHaveBeenCalledWith('node-toggle', 1)
		expect(emit).toHaveBeenCalledWith('update:expandedNodes', expect.any(Set))

		// selectNode emits all selection events
		const rootNode = { id: 1, name: 'Root' }
		wrapper.vm.selectNode(rootNode)
		expect(emit).toHaveBeenCalledWith('update:modelValue', rootNode)
		expect(emit).toHaveBeenCalledWith('update:selectedNode', rootNode)
		expect(emit).toHaveBeenCalledWith('select', rootNode)
		expect(emit).toHaveBeenCalledWith('node-click', rootNode)

		// Swap dataProvider reapplies active searchtext filter and expandedNodes
		await wrapper.setProps({ dataProvider: dp2 })
		expect(dp2.filter).toEqual(expect.objectContaining({
			field: { name: 'Root' },
			active: true
		}))
		expect(dp2.expandedNodes.has(2)).toBe(true)

		// Disabled state blocks both toggleNode and selectNode
		await wrapper.setProps({ disabled: true })
		const emitCountBeforeDisabled = emit.mock.calls.length
		wrapper.vm.toggleNode(10)
		wrapper.vm.selectNode({ id: 10 })
		expect(wrapper.vm.expandedNodes.has(10)).toBe(false)
		expect(emit.mock.calls).toHaveLength(emitCountBeforeDisabled)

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

		expect(mockDp.expandedNodes).toEqual(new Set([1]))
		expect(mockDp.clearVisibleCache).toHaveBeenCalledTimes(1)
		expect(mockDp.updatePageData).toHaveBeenCalledTimes(1)
		expect(mockDp.notify).toHaveBeenCalledTimes(1)

		// Toggle add and delete without dp.toggleNode emits Array when expandedNodes prop is an Array
		wrapper.vm.toggleNode(2)
		expect(wrapper.vm.expandedNodes.has(2)).toBe(true)
		expect(emit).toHaveBeenCalledWith('node-toggle', 2)
		expect(emit).toHaveBeenLastCalledWith('update:expandedNodes', [1, 2])

		wrapper.vm.toggleNode(2)
		expect(wrapper.vm.expandedNodes.has(2)).toBe(false)
		expect(emit).toHaveBeenLastCalledWith('update:expandedNodes', [1])

		wrapper.unmount()
	})
})
