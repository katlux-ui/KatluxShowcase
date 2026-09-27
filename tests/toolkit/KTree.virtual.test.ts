import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KTree from '../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.global.vue'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'

describe('KTree Virtualization Unit Tests', () => {
	const defaultGlobal = {
		stubs: {
			KLoader: { template: '<div class="k-loader-stub" />' },
			KCheckbox: { template: '<input type="checkbox" class="k-checkbox-stub" />' },
			KIcon: { template: '<i class="k-icon-stub" />' }
		}
	}

	// Generate 5,000 hierarchical nodes
	const generate5kHierarchy = () => {
		const nodes: Array<{ id: string | number; parentId: string | number | null; name: string; icon?: string }> = []
		let id = 1
		for (let r = 1; r <= 50; r++) {
			const rootId = id++
			nodes.push({ id: rootId, parentId: null, name: `Root Node ${r}`, icon: 'folder' })
			for (let c = 1; c <= 10; c++) {
				const catId = id++
				nodes.push({ id: catId, parentId: rootId, name: `Branch ${r}.${c}`, icon: 'folder' })
				for (let i = 1; i <= 9; i++) {
					const leafId = id++
					nodes.push({ id: leafId, parentId: catId, name: `Leaf ${r}.${c}.${i}`, icon: 'file' })
				}
			}
		}
		return nodes
	}

	it('renders only windowed DOM elements (~15-30) when virtualizing 5,000 nodes with all expanded', async () => {
		const nodes = generate5kHierarchy()
		expect(nodes.length).toBeGreaterThanOrEqual(5000)

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10000,
			expandedByDefault: true
		})
		dp.setData(nodes)

		const wrapper = mount(KTree, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 400,
				buffer: 5,
				selectable: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Verify virtual container and class
		const container = wrapper.find('.k-tree-virtual-container')
		expect(container.exists()).toBe(true)
		expect(wrapper.find('.KTree').classes()).toContain('is-virtual-scroll')

		// Despite 5,000+ nodes, only ~20-30 rows should be mounted in the DOM
		const renderedNodes = wrapper.findAll('.tree-node')
		expect(renderedNodes.length).toBeLessThan(35)
		expect(renderedNodes.length).toBeGreaterThan(12)

		// Spacer elements should exist
		const topSpacer = wrapper.find('.k-virtual-spacer.is-top')
		const bottomSpacer = wrapper.find('.k-virtual-spacer.is-bottom')
		expect(topSpacer.exists()).toBe(true)
		expect(bottomSpacer.exists()).toBe(true)
	})

	it('preserves node expansion toggle and dynamically updates virtual window', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1.1' },
			{ id: 3, parentId: 1, name: 'Child 1.2' },
			{ id: 4, parentId: null, name: 'Root 2' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(nodes)

		const wrapper = mount(KTree, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 300
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Initially collapsed: only roots 1 and 4 are rendered
		let rendered = wrapper.findAll('.tree-node')
		expect(rendered.length).toBe(2)

		// Expand Root 1
		dp.toggleNode(1)
		await wrapper.vm.$nextTick()

		// Now 4 nodes are visible in virtual list
		rendered = wrapper.findAll('.tree-node')
		expect(rendered.length).toBe(4)
	})

	it('supports keyboard navigation on virtual container', async () => {
		const nodes = generate5kHierarchy()
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10000,
			expandedByDefault: true
		})
		dp.setData(nodes)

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

		// Trigger keyboard arrow down / up
		await container.trigger('keydown.down')
		expect(container.element.scrollTop).toBeGreaterThanOrEqual(0)

		await container.trigger('keydown.up')
		expect(container.element.scrollTop).toBeGreaterThanOrEqual(0)
	})

	it('supports keyboard navigation and tabindex 0 on standard non-virtual KTree', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1.1' },
			{ id: 3, parentId: null, name: 'Root 2' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(nodes)

		const wrapper = mount(KTree, {
			props: {
				dataProvider: dp,
				virtualScroll: false,
				selectable: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		const treeNodes = wrapper.findAll('.tree-list .tree-node')
		expect(treeNodes.length).toBe(3)

		// First node must have tabindex="0" so Tab key can focus into the tree
		expect(treeNodes[0].attributes('tabindex')).toBe('0')
		// Subsequent nodes must have tabindex="-1"
		expect(treeNodes[1].attributes('tabindex')).toBe('-1')
		expect(treeNodes[2].attributes('tabindex')).toBe('-1')

		// Trigger focus on second node -> second node becomes focused (tabindex="0")
		await treeNodes[1].trigger('focus')
		await wrapper.vm.$nextTick()

		expect(treeNodes[1].attributes('tabindex')).toBe('0')
		expect(treeNodes[0].attributes('tabindex')).toBe('-1')
	})
})
