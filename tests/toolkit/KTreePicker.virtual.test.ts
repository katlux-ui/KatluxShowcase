import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import KTreePicker from '#toolkit/components/KTreePicker/KTreePicker.global.vue'
import KTree from '#toolkit/components/KTree/KTree.global.vue'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'

describe('KTreePicker Virtualization Unit Tests', () => {
	const defaultGlobal = {
		components: {
			KTree
		},
		stubs: {
			KCombobox: {
				props: ['label', 'disabled', 'isOptionsOpen', 'labelField', 'placeholder'],
				template: `
					<div class="k-combobox-stub">
						<slot />
					</div>
				`
			},
			KTextbox: { template: '<input class="k-textbox-stub" />' },
			KLoader: { template: '<div class="k-loader-stub" />' },
			KCheckbox: { template: '<input type="checkbox" class="k-checkbox-stub" />' },
			KIcon: { template: '<i class="k-icon-stub" />' }
		}
	}

	const generate5kHierarchy = () => {
		const nodes: Array<{ id: string | number; parentId: string | number | null; name: string }> = []
		let id = 1
		for (let r = 1; r <= 50; r++) {
			const rootId = id++
			nodes.push({ id: rootId, parentId: null, name: `Department ${r}` })
			for (let c = 1; c <= 10; c++) {
				const catId = id++
				nodes.push({ id: catId, parentId: rootId, name: `Team ${r}.${c}` })
				for (let i = 1; i <= 9; i++) {
					const leafId = id++
					nodes.push({ id: leafId, parentId: catId, name: `Member ${r}.${c}.${i}` })
				}
			}
		}
		return nodes
	}

	it('forwards virtual scrolling props to KTree and windows massive datasets', async () => {
		const nodes = generate5kHierarchy()
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10000,
			expandedByDefault: true
		})
		dp.setData(nodes)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 350,
				buffer: 6,
				isOptionsOpen: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Tree container should receive is-virtual class
		const treeContainer = wrapper.find('.KTreePicker__tree-container')
		expect(treeContainer.classes()).toContain('is-virtual')

		// KTree inside KTreePicker should have virtual container rendered
		const virtualContainer = wrapper.find('.k-tree-virtual-container')
		expect(virtualContainer.exists()).toBe(true)

		// Rendered nodes should be windowed (~15-30)
		const renderedNodes = wrapper.findAll('.tree-node')
		expect(renderedNodes.length).toBeLessThan(35)
		expect(renderedNodes.length).toBeGreaterThan(10)
	})

	it('emits update:modelValue when a virtual tree node is selected', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Root Node' },
			{ id: 2, parentId: 1, name: 'Child Node' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(nodes)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				virtualScroll: true,
				isOptionsOpen: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Click the first node label
		const firstNodeLabel = wrapper.find('.node-label')
		expect(firstNodeLabel.exists()).toBe(true)
		await firstNodeLabel.trigger('click')

		// Should emit update:modelValue
		expect(wrapper.emitted('update:modelValue')).toBeTruthy()
		const emittedVal = wrapper.emitted('update:modelValue')![0][0]
		expect(emittedVal).toBe(1)
	})

	it('recalculates height every time a node is expanded or closed', async () => {
		const hierarchy = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 11, parentId: 1, name: 'Child 1.1' },
			{ id: 12, parentId: 1, name: 'Child 1.2' },
			{ id: 13, parentId: 1, name: 'Child 1.3' },
			{ id: 14, parentId: 1, name: 'Child 1.4' },
			{ id: 15, parentId: 1, name: 'Child 1.5' },
			{ id: 2, parentId: null, name: 'Root 2' },
			{ id: 21, parentId: 2, name: 'Child 2.1' },
			{ id: 22, parentId: 2, name: 'Child 2.2' },
			{ id: 23, parentId: 2, name: 'Child 2.3' },
		]

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(hierarchy)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 300,
				isOptionsOpen: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Initially, only the 2 root nodes are visible
		expect(dp.allVisibleRows.length).toBe(2)
		const treeContainer = wrapper.find('.KTreePicker__tree-container')
		// Initial height: 2 items * 32px + 20px padding = 84px
		expect(treeContainer.attributes('style')).toContain('height: 84px')

		// 1. Expand Root 1 (5 children added -> 7 visible nodes)
		dp.toggleNode(1)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(dp.allVisibleRows.length).toBe(7)
		// Recalculated height: 7 items * 32px + 20px padding = 244px
		expect(treeContainer.attributes('style')).toContain('height: 244px')

		// 2. Expand Root 2 (3 children added -> 10 visible nodes)
		// 10 * 32 = 320px > viewportHeight (300px), so capped at 300px + 20px padding = 320px
		dp.toggleNode(2)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(dp.allVisibleRows.length).toBe(10)
		expect(treeContainer.attributes('style')).toContain('height: 320px')

		// 3. Close Root 1 (5 children removed -> 5 visible nodes)
		dp.toggleNode(1)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(dp.allVisibleRows.length).toBe(5)
		// Recalculated height shrunk down to: 5 items * 32px + 20px padding = 180px
		expect(treeContainer.attributes('style')).toContain('height: 180px')

		// 4. Close Root 2 (3 children removed -> back to 2 root nodes)
		dp.toggleNode(2)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(dp.allVisibleRows.length).toBe(2)
		// Recalculated height shrunk back down to: 2 items * 32px + 20px padding = 84px
		expect(treeContainer.attributes('style')).toContain('height: 84px')
	})

	it('emits node-toggle event and recalculates height when user clicks the toggle chevron', async () => {
		const hierarchy = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 11, parentId: 1, name: 'Child 1.1' },
			{ id: 12, parentId: 1, name: 'Child 1.2' },
		]

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(hierarchy)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 300,
				isOptionsOpen: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		const treeContainer = wrapper.find('.KTreePicker__tree-container')
		expect(treeContainer.attributes('style')).toContain('height: 52px') // 1 item * 32 + 20 = 52px (only 1 root)

		// Click the chevron toggle button of Root 1
		const toggleBtn = wrapper.find('.tree-toggle')
		expect(toggleBtn.exists()).toBe(true)
		await toggleBtn.trigger('click')

		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Should emit node-toggle with id 1
		expect(wrapper.emitted('node-toggle')).toBeTruthy()
		expect(wrapper.emitted('node-toggle')![0][0]).toBe(1)

		// Height should have expanded to include 3 items: 3 * 32 + 20 = 116px
		expect(treeContainer.attributes('style')).toContain('height: 116px')

		// Click toggle again to close
		await toggleBtn.trigger('click')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Height should shrink back to 52px
		expect(treeContainer.attributes('style')).toContain('height: 52px')
	})

	it('filters virtual scroll nodes and recalculates container height on search', async () => {
		const hierarchy = [
			{ id: 1, parentId: null, name: 'Engineering' },
			{ id: 11, parentId: 1, name: 'Frontend Team' },
			{ id: 12, parentId: 1, name: 'Backend Team' },
			{ id: 2, parentId: null, name: 'Marketing' },
			{ id: 21, parentId: 2, name: 'SEO Team' },
			{ id: 22, parentId: 2, name: 'Content Team' },
		]

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(hierarchy)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				virtualScroll: true,
				searchbox: true,
				itemHeight: 32,
				viewportHeight: 400,
				isOptionsOpen: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// All 6 items are expanded and visible: 6 * 32 + 44 (searchbox) + 20 (padding) = 256px
		expect(dp.allVisibleRows.length).toBe(6)
		const treeContainer = wrapper.find('.KTreePicker__tree-container')
		expect(treeContainer.attributes('style')).toContain('height: 256px')

		// Filter for "Frontend"
		await wrapper.setProps({ searchtext: 'Frontend' })
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Should keep Root "Engineering" (ancestor) and "Frontend Team" (match)
		expect(dp.allVisibleRows.length).toBe(2)
		const names = dp.allVisibleRows.map((r: any) => r.name)
		expect(names).toContain('Engineering')
		expect(names).toContain('Frontend Team')
		expect(names).not.toContain('Marketing')
		expect(names).not.toContain('SEO Team')

		// Height recalculates for filtered count (2 items * 32 + 44 searchbox + 20 padding = 128px)
		expect(treeContainer.attributes('style')).toContain('height: 128px')

		// Clear search
		await wrapper.setProps({ searchtext: '' })
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// All 6 items restored and height expanded back
		expect(dp.allVisibleRows.length).toBe(6)
		expect(treeContainer.attributes('style')).toContain('height: 256px')
	})

	it('multi-select retains selected item on click without double-firing or immediate deselect', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Item 1' },
			{ id: 2, parentId: null, name: 'Item 2' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(nodes)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				multiSelect: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Trigger select on KTree child
		const tree = wrapper.findComponent(KTree)
		expect(tree.exists()).toBe(true)

		tree.vm.$emit('select', nodes[0])
		await wrapper.vm.$nextTick()

		// The update:modelValue event must have been emitted with [1]
		const modelValueEmits = wrapper.emitted('update:modelValue')
		expect(modelValueEmits).toBeDefined()
		expect(modelValueEmits!.length).toBe(1)
		expect(modelValueEmits![0][0]).toEqual([1])
	})

	describe('Keyboard Interaction', () => {
		const createTreeHierarchy = () => [
			{ id: 1, parentId: null, name: 'Engineering' },
			{ id: 11, parentId: 1, name: 'Frontend' },
			{ id: 12, parentId: 1, name: 'Backend' },
			{ id: 2, parentId: null, name: 'Design' },
			{ id: 21, parentId: 2, name: 'UX Research' }
		]

		it('navigates tree nodes with ArrowDown, ArrowUp, Home, End, ArrowRight, ArrowLeft, Space, and Enter in virtual mode', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(createTreeHierarchy())

			const wrapper = mount(KTreePicker, {
				attachTo: document.body,
				props: {
					dataProvider: dp,
					labelField: 'name',
					virtualScroll: true,
					itemHeight: 32,
					viewportHeight: 300,
					isOptionsOpen: true
				},
				global: defaultGlobal
			})

			await nextTick()

			// Initially only roots (id 1, id 2) are visible; first node has tabindex="0"
			let nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes.map(n => n.attributes('data-node-id'))).toEqual(['1', '2'])
			expect(nodes[0].attributes('tabindex')).toBe('0')
			expect(nodes[1].attributes('tabindex')).toBe('-1')

			// ArrowDown moves focus from Engineering (1) to Design (2)
			await nodes[0].trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[0].attributes('tabindex')).toBe('-1')
			expect(nodes[1].attributes('tabindex')).toBe('0')

			// Home returns focus to first node (Engineering)
			await nodes[1].trigger('keydown', { key: 'Home' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[0].attributes('tabindex')).toBe('0')

			// End moves focus to last visible node (Design)
			await nodes[0].trigger('keydown', { key: 'End' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[1].attributes('tabindex')).toBe('0')

			// ArrowUp returns focus to Engineering (1)
			await nodes[1].trigger('keydown', { key: 'ArrowUp' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[0].attributes('tabindex')).toBe('0')

			// ArrowRight expands Engineering (1) without moving focus yet
			await nodes[0].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			await nextTick()
			expect(wrapper.emitted('node-toggle')?.[0]).toEqual([1])
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes.map(n => n.attributes('data-node-id'))).toEqual(['1', '11', '12', '2'])
			expect(nodes[0].attributes('aria-expanded')).toBe('true')
			expect(nodes[0].attributes('tabindex')).toBe('0')

			// Second ArrowRight on already-expanded parent moves focus to first child (Frontend: 11)
			await nodes[0].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[1].attributes('tabindex')).toBe('0')

			// ArrowLeft on child returns focus to parent (Engineering: 1)
			await nodes[1].trigger('keydown', { key: 'ArrowLeft' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes[0].attributes('tabindex')).toBe('0')

			// Space on parent toggles collapse
			await nodes[0].trigger('keydown', { key: ' ' })
			await nextTick()
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			expect(nodes.map(n => n.attributes('data-node-id'))).toEqual(['1', '2'])

			// ArrowRight to expand again, ArrowDown to Frontend (11), Enter to select it
			await nodes[0].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			await nodes[0].trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			nodes = wrapper.findAll('.tree-node[role="treeitem"]')
			await nodes[1].trigger('keydown', { key: 'Enter' })
			await nextTick()

			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([11])

			wrapper.unmount()
		})

		it('opens and closes KTreePicker dropdown via combobox trigger ArrowDown, Enter, and Escape', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData(createTreeHierarchy())

			const wrapper = mount(KTreePicker, {
				attachTo: document.body,
				props: {
					dataProvider: dp,
					labelField: 'name',
					placeholder: 'Pick department'
				},
				global: {
					components: { KTree }
				}
			})

			await flushPromises()

			const trigger = wrapper.find('[role="combobox"]')
			expect(trigger.exists()).toBe(true)
			expect(trigger.attributes('tabindex')).toBe('0')
			expect(trigger.attributes('aria-expanded')).toBe('false')

			// ArrowDown on closed trigger opens dropdown
			await trigger.trigger('keydown', { key: 'ArrowDown' })
			await flushPromises()
			expect(trigger.attributes('aria-expanded')).toBe('true')
			expect(wrapper.emitted('update:isOptionsOpen')?.at(-1)).toEqual([true])

			// Escape closes dropdown
			await trigger.trigger('keydown', { key: 'Escape' })
			await flushPromises()
			expect(trigger.attributes('aria-expanded')).toBe('false')
			expect(wrapper.emitted('update:isOptionsOpen')?.at(-1)).toEqual([false])

			// Enter on closed trigger opens dropdown, window Escape closes it
			await trigger.trigger('keydown', { key: 'Enter' })
			await flushPromises()
			expect(trigger.attributes('aria-expanded')).toBe('true')

			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
			await flushPromises()
			expect(trigger.attributes('aria-expanded')).toBe('false')

			wrapper.unmount()
		})
	})
})
