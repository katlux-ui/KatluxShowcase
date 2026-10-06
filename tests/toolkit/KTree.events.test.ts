import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import KTree from '../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.global.vue'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'
import {
	registerPresetComponents,
	clearPresetComponentCache
} from '../../packages/katlux-toolkit/src/runtime/composables/usePresetComponent'

describe('TASK-026-2: KTree Global -> Preset Event Binding & WAI-ARIA Keyboard Accessibility', () => {
	const defaultGlobal = {
		stubs: {
			KLoader: { template: '<div class="k-loader-stub" />' },
			KCheckbox: { template: '<input type="checkbox" class="k-checkbox-stub" />' },
			KIcon: { template: '<i class="k-icon-stub" />' }
		}
	}

	const sampleNodes = [
		{ id: 1, parentId: null, name: 'Root 1' },
		{ id: 2, parentId: 1, name: 'Child 1.1' },
		{ id: 3, parentId: 1, name: 'Child 1.2' },
		{ id: 4, parentId: null, name: 'Root 2' },
		{ id: 5, parentId: 4, name: 'Child 2.1' }
	]

	const generate5kHierarchy = () => {
		const nodes: Array<{ id: string | number; parentId: string | number | null; name: string }> = []
		let id = 1
		for (let r = 1; r <= 50; r++) {
			const rootId = id++
			nodes.push({ id: rootId, parentId: null, name: `Root Node ${r}` })
			for (let c = 1; c <= 10; c++) {
				const catId = id++
				nodes.push({ id: catId, parentId: rootId, name: `Branch ${r}.${c}` })
				for (let i = 1; i <= 9; i++) {
					const leafId = id++
					nodes.push({ id: leafId, parentId: catId, name: `Leaf ${r}.${c}.${i}` })
				}
			}
		}
		return nodes
	}

	beforeEach(() => {
		clearPresetComponentCache()
	})

	afterEach(() => {
		clearPresetComponentCache()
		delete (globalThis as any).useAppConfig
		vi.restoreAllMocks()
	})

	describe('1. Event Propagation', () => {
		it('clicking a node makes consumer receive exactly once each in order: update:modelValue, update:selectedNode, select, node-click with node payload', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const eventOrder: string[] = []
			const eventPayloads: Record<string, any[]> = {
				'update:modelValue': [],
				'update:selectedNode': [],
				select: [],
				'node-click': []
			}

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					'onUpdate:modelValue': (payload: any) => {
						eventOrder.push('update:modelValue')
						eventPayloads['update:modelValue'].push(payload)
					},
					'onUpdate:selectedNode': (payload: any) => {
						eventOrder.push('update:selectedNode')
						eventPayloads['update:selectedNode'].push(payload)
					},
					onSelect: (payload: any) => {
						eventOrder.push('select')
						eventPayloads.select.push(payload)
					},
					'onNode-click': (payload: any) => {
						eventOrder.push('node-click')
						eventPayloads['node-click'].push(payload)
					}
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const nodeLabel = wrapper.find('.tree-node[data-node-id="1"] .node-label')
			expect(nodeLabel.exists()).toBe(true)

			await nodeLabel.trigger('click')

			// Verify chronological execution order
			expect(eventOrder).toEqual([
				'update:modelValue',
				'update:selectedNode',
				'select',
				'node-click'
			])

			// Verify payloads and single invocation
			expect(eventPayloads['update:modelValue'].length).toBe(1)
			expect(eventPayloads['update:modelValue'][0].id).toBe(1)
			expect(eventPayloads['update:selectedNode'].length).toBe(1)
			expect(eventPayloads['update:selectedNode'][0].id).toBe(1)
			expect(eventPayloads.select.length).toBe(1)
			expect(eventPayloads.select[0].id).toBe(1)
			expect(eventPayloads['node-click'].length).toBe(1)
			expect(eventPayloads['node-click'][0].id).toBe(1)
		})

		it('clicking the toggle chevron makes consumer receive node-toggle exactly once and update:expandedNodes with a Set/Array containing the id', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(sampleNodes)

			const toggleEmitted: any[] = []
			const expandedEmitted: any[] = []
			const selectEmitted: any[] = []

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					'onNode-toggle': (id: any) => toggleEmitted.push(id),
					'onUpdate:expandedNodes': (nodes: any) => expandedEmitted.push(nodes),
					onSelect: (node: any) => selectEmitted.push(node)
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const toggleChevron = wrapper.find('.tree-node[data-node-id="1"] .tree-toggle')
			expect(toggleChevron.exists()).toBe(true)

			await toggleChevron.trigger('click')

			// Exactly one toggle and one expandedNodes event
			expect(toggleEmitted).toEqual([1])
			expect(expandedEmitted.length).toBe(1)

			const currentExpanded = expandedEmitted[0]
			const containsOne = currentExpanded instanceof Set
				? currentExpanded.has(1)
				: (Array.isArray(currentExpanded) && currentExpanded.includes(1))
			expect(containsOne).toBe(true)

			// Chevron click must NOT trigger selection
			expect(selectEmitted.length).toBe(0)
		})

		it('v-model:expandedNodes round-trip: parent-controlled expansion renders children and toggling updates parent ref', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(sampleNodes)

			const HostComponent = defineComponent({
				components: { KTree },
				setup() {
					const expanded = ref<Set<string | number>>(new Set([1]))
					return { expanded, dp }
				},
				template: `
					<div>
						<button id="external-expand" @click="expanded = new Set([1, 4])">Expand Both</button>
						<KTree :dataProvider="dp" v-model:expandedNodes="expanded" />
					</div>
				`
			})

			const wrapper = mount(HostComponent, { global: defaultGlobal })
			await wrapper.vm.$nextTick()

			// Initially: Root 1 (expanded) -> children 2 and 3 visible. Root 4 (collapsed) -> child 5 not visible.
			expect(wrapper.find('.tree-node[data-node-id="2"]').exists()).toBe(true)
			expect(wrapper.find('.tree-node[data-node-id="3"]').exists()).toBe(true)
			expect(wrapper.find('.tree-node[data-node-id="5"]').exists()).toBe(false)

			// Update parent ref externally
			await wrapper.find('#external-expand').trigger('click')
			await wrapper.vm.$nextTick()

			// Now Root 4 is also expanded, child 5 is rendered
			expect(wrapper.find('.tree-node[data-node-id="5"]').exists()).toBe(true)

			// Click toggle chevron on Root 4 to collapse it via UI
			const chevron4 = wrapper.find('.tree-node[data-node-id="4"] .tree-toggle')
			await chevron4.trigger('click')
			await wrapper.vm.$nextTick()

			// Parent ref must now not contain 4
			const hostVm = wrapper.vm as any
			expect(hostVm.expanded.has(4)).toBe(false)
			expect(hostVm.expanded.has(1)).toBe(true)
			expect(wrapper.find('.tree-node[data-node-id="5"]').exists()).toBe(false)
		})

		it('v-model:searchtext emits update:searchtext and tree filters', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const HostSearch = defineComponent({
				components: { KTree },
				setup() {
					const search = ref('')
					return { search, dp }
				},
				template: `
					<div>
						<button id="set-search" @click="search = 'Child 1.2'">Filter</button>
						<KTree :dataProvider="dp" v-model:searchtext="search" />
					</div>
				`
			})

			const wrapper = mount(HostSearch, { global: defaultGlobal })
			await wrapper.vm.$nextTick()

			// All nodes initially visible
			expect(wrapper.findAll('.tree-node').length).toBe(5)

			// Update search ref
			await wrapper.find('#set-search').trigger('click')
			await wrapper.vm.$nextTick()

			// Only Child 1.2 and its parent Root 1 should be visible
			const visibleNodes = wrapper.findAll('.tree-node')
			expect(visibleNodes.length).toBe(2)
			expect(wrapper.find('.tree-node[data-node-id="1"]').exists()).toBe(true)
			expect(wrapper.find('.tree-node[data-node-id="3"]').exists()).toBe(true)
			expect(wrapper.find('.tree-node[data-node-id="2"]').exists()).toBe(false)
			expect(wrapper.find('.tree-node[data-node-id="4"]').exists()).toBe(false)
		})

		it('disabled: true emits nothing on click or chevron toggle', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					disabled: true
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const nodeLabel = wrapper.find('.tree-node[data-node-id="1"] .node-label')
			await nodeLabel.trigger('click')

			const toggleChevron = wrapper.find('.tree-node[data-node-id="1"] .tree-toggle')
			await toggleChevron.trigger('click')

			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			expect(wrapper.emitted('update:selectedNode')).toBeUndefined()
			expect(wrapper.emitted('select')).toBeUndefined()
			expect(wrapper.emitted('node-click')).toBeUndefined()
			expect(wrapper.emitted('node-toggle')).toBeUndefined()
			expect(wrapper.emitted('update:expandedNodes')).toBeUndefined()
		})

		it('custom preset: registers minimal preset emitting only select without Vue extraneous listeners warning', async () => {
			const MinimalPreset = defineComponent({
				name: 'MinimalPreset',
				props: ['visibleRows', 'labelField'],
				emits: ['select'],
				setup(props, { emit }) {
					return () => h('div', { class: 'minimal-tree-root' }, [
						props.visibleRows?.map((row: any) =>
							h('div', {
								class: 'minimal-tree-row',
								key: row.id,
								onClick: () => emit('select', row)
							}, row.name)
						)
					])
				}
			})

			registerPresetComponents('minimal', { KTree: MinimalPreset })
			;(globalThis as any).useAppConfig = () => ({
				katluxToolkit: { activePreset: ['minimal'] }
			})

			const warnSpy = vi.spyOn(console, 'warn')

			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const selectEvents: any[] = []
			const nodeClickEvents: any[] = []

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					onSelect: (row: any) => selectEvents.push(row),
					'onNode-click': (row: any) => nodeClickEvents.push(row),
					'onUpdate:modelValue': () => {},
					'onUpdate:selectedNode': () => {},
					'onNode-toggle': () => {},
					'onUpdate:expandedNodes': () => {}
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			expect(wrapper.find('.minimal-tree-root').exists()).toBe(true)

			// Assert no Vue extraneous listener warning was printed
			const extraneousWarnings = warnSpy.mock.calls.filter(([arg]) =>
				typeof arg === 'string' && /extraneous.*listener/i.test(arg)
			)
			expect(extraneousWarnings.length).toBe(0)

			// Verify preset emit triggers KTree select and node-click
			await wrapper.find('.minimal-tree-row').trigger('click')
			expect(selectEvents.length).toBe(1)
			expect(nodeClickEvents.length).toBe(1)
			expect(selectEvents[0].id).toBe(1)
		})

		it('slots forwarded: custom #node slot renders inside the preset with expected scope props', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: { dataProvider: dp },
				slots: {
					node: `<template #node="{ node, data }">
						<span class="custom-node-slot">Slot Node: {{ data.name }} (ID: {{ node.id }})</span>
					</template>`
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const slotElements = wrapper.findAll('.custom-node-slot')
			expect(slotElements.length).toBeGreaterThan(0)
			expect(slotElements[0].text()).toBe('Slot Node: Root 1 (ID: 1)')
		})
	})

	describe('2. WAI-ARIA Keyboard Compliance', () => {
		it('ArrowRight: expands closed parent, focuses first child on open parent, no-op on leaf', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: { dataProvider: dp },
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const root1 = wrapper.find('.tree-node[data-node-id="1"]')
			expect(root1.attributes('aria-expanded')).toBe('false')

			// 1. On closed parent: expands, focus stays on parent
			await root1.trigger('keydown', { key: 'ArrowRight' })
			await wrapper.vm.$nextTick()

			expect(root1.attributes('aria-expanded')).toBe('true')
			expect(root1.attributes('tabindex')).toBe('0')
			expect(wrapper.find('.tree-node[data-node-id="2"]').exists()).toBe(true)

			// 2. On open parent: moves focus to first child
			await root1.trigger('keydown', { key: 'ArrowRight' })
			await wrapper.vm.$nextTick()

			const child11 = wrapper.find('.tree-node[data-node-id="2"]')
			expect(child11.attributes('tabindex')).toBe('0')
			expect(root1.attributes('tabindex')).toBe('-1')

			// 3. On leaf node: does nothing
			await child11.trigger('keydown', { key: 'ArrowRight' })
			await wrapper.vm.$nextTick()

			expect(child11.attributes('tabindex')).toBe('0')
		})

		it('ArrowLeft: collapses open parent, focuses parent on child or closed node', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: { dataProvider: dp },
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			// Focus child 1.1 first
			const child11 = wrapper.find('.tree-node[data-node-id="2"]')
			await child11.trigger('focus')
			await wrapper.vm.$nextTick()
			expect(child11.attributes('tabindex')).toBe('0')

			// 1. On child node: moves focus to parent Root 1
			await child11.trigger('keydown', { key: 'ArrowLeft' })
			await wrapper.vm.$nextTick()

			const root1 = wrapper.find('.tree-node[data-node-id="1"]')
			expect(root1.attributes('tabindex')).toBe('0')
			expect(wrapper.find('.tree-node[data-node-id="2"]').attributes('tabindex')).toBe('-1')

			// 2. On open parent: collapses parent
			expect(root1.attributes('aria-expanded')).toBe('true')
			await root1.trigger('keydown', { key: 'ArrowLeft' })
			await wrapper.vm.$nextTick()

			expect(root1.attributes('aria-expanded')).toBe('false')
			expect(root1.attributes('tabindex')).toBe('0')
			expect(wrapper.find('.tree-node[data-node-id="2"]').exists()).toBe(false)

			// 3. On closed root node (no parent): does nothing
			await root1.trigger('keydown', { key: 'ArrowLeft' })
			await wrapper.vm.$nextTick()
			expect(root1.attributes('tabindex')).toBe('0')
		})

		it('Home / End: moves focus to first and last visible node', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: { dataProvider: dp },
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const nodes = wrapper.findAll('.tree-node')
			expect(nodes.length).toBe(5)

			// Focus middle node (Child 1.2, id: 3)
			await nodes[2].trigger('focus')
			await wrapper.vm.$nextTick()
			expect(nodes[2].attributes('tabindex')).toBe('0')

			// Home -> moves to first visible node (Root 1)
			await nodes[2].trigger('keydown', { key: 'Home' })
			await wrapper.vm.$nextTick()

			const refreshedNodes = wrapper.findAll('.tree-node')
			expect(refreshedNodes[0].attributes('tabindex')).toBe('0')
			expect(refreshedNodes[2].attributes('tabindex')).toBe('-1')

			// End -> moves to last visible node (Child 2.1, id: 5)
			await refreshedNodes[0].trigger('keydown', { key: 'End' })
			await wrapper.vm.$nextTick()

			const finalNodes = wrapper.findAll('.tree-node')
			expect(finalNodes[4].attributes('tabindex')).toBe('0')
			expect(finalNodes[0].attributes('tabindex')).toBe('-1')
		})

		it('aria-selected is present and accurate on the selected treeitem', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					modelValue: { id: 3 }
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const node3 = wrapper.find('.tree-node[data-node-id="3"]')
			const node1 = wrapper.find('.tree-node[data-node-id="1"]')

			expect(node3.attributes('aria-selected')).toBe('true')
			expect(node1.attributes('aria-selected')).toBe('false')
		})

		it('role="group" wraps children in non-virtual mode; virtual mode sets aria-setsize and aria-posinset', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			// 1. Non-virtual mode: role="group"
			const nonVirtualWrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: false
				},
				global: defaultGlobal
			})

			await nonVirtualWrapper.vm.$nextTick()

			const root1Group = nonVirtualWrapper.find('.tree-node[data-node-id="1"] .tree-node-group')
			expect(root1Group.exists()).toBe(true)
			expect(root1Group.attributes('role')).toBe('group')

			const childItems = root1Group.findAll('.tree-node')
			expect(childItems.length).toBe(2)

			// 2. Virtual mode: aria-setsize and aria-posinset on flat treeitems
			const virtualWrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 32,
					viewportHeight: 400
				},
				global: defaultGlobal
			})

			await virtualWrapper.vm.$nextTick()

			// Roots: 1 and 4 (2 siblings at depth 0)
			const vRoot1 = virtualWrapper.find('.tree-node[data-node-id="1"]')
			const vRoot2 = virtualWrapper.find('.tree-node[data-node-id="4"]')
			expect(vRoot1.attributes('aria-level')).toBe('1')
			expect(vRoot1.attributes('aria-setsize')).toBe('2')
			expect(vRoot1.attributes('aria-posinset')).toBe('1')

			expect(vRoot2.attributes('aria-level')).toBe('1')
			expect(vRoot2.attributes('aria-setsize')).toBe('2')
			expect(vRoot2.attributes('aria-posinset')).toBe('2')

			// Children of Root 1: 2 and 3 (2 siblings at depth 1)
			const vChild1 = virtualWrapper.find('.tree-node[data-node-id="2"]')
			const vChild2 = virtualWrapper.find('.tree-node[data-node-id="3"]')
			expect(vChild1.attributes('aria-level')).toBe('2')
			expect(vChild1.attributes('aria-setsize')).toBe('2')
			expect(vChild1.attributes('aria-posinset')).toBe('1')

			expect(vChild2.attributes('aria-level')).toBe('2')
			expect(vChild2.attributes('aria-setsize')).toBe('2')
			expect(vChild2.attributes('aria-posinset')).toBe('2')
		})

		it('no double tab stops from inner container: only active treeitem has tabindex 0', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(sampleNodes)

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 32,
					viewportHeight: 400
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const container = wrapper.find('.k-tree-virtual-container')
			expect(container.exists()).toBe(true)
			expect(container.attributes('tabindex')).toBeUndefined()
			expect(container.attributes('role')).toBeUndefined()

			// Exactly one element in tree has tabindex="0"
			const zeroTabElements = wrapper.findAll('[tabindex="0"]')
			expect(zeroTabElements.length).toBe(1)
			expect(zeroTabElements[0].classes()).toContain('tree-node')
		})

		it('focus stays visible in virtual mode: End on 5,000-node tree scrolls to last node and focuses it', async () => {
			const nodes5k = generate5kHierarchy()
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10000,
				expandedByDefault: true
			})
			dp.setData(nodes5k)

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 32,
					viewportHeight: 400,
					buffer: 5
				},
				attachTo: document.body,
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const firstNode = wrapper.find('.tree-node[data-node-id="1"]')
			expect(firstNode.exists()).toBe(true)
			expect(firstNode.attributes('tabindex')).toBe('0')

			// Trigger End key
			await firstNode.trigger('keydown', { key: 'End' })
			await wrapper.vm.$nextTick()

			// Last node ID in 5k hierarchy
			const lastNodeId = nodes5k[nodes5k.length - 1].id
			const lastNode = wrapper.find(`.tree-node[data-node-id="${lastNodeId}"]`)
			expect(lastNode.exists()).toBe(true)
			expect(lastNode.attributes('tabindex')).toBe('0')

			// First node has scrolled out of virtual window and is unmounted
			expect(wrapper.find('.tree-node[data-node-id="1"]').exists()).toBe(false)

			// Exactly one element in tree has tabindex="0" (the active last node)
			const zeroTabs = wrapper.findAll('[tabindex="0"]')
			expect(zeroTabs.length).toBe(1)
			expect(zeroTabs[0].attributes('data-node-id')).toBe(String(lastNodeId))

			wrapper.unmount()
		})
	})
})
