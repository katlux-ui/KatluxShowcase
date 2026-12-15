import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CTreeServerDataProvider } from '@katlux/providers'
import KTreeDefault from '#toolkit/presets/default/components/KTree/KTree.vue'

describe('KTree', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	const stubs = {
		KLoader: { template: '<div class="k-loader" />' },
		KButton: { template: '<button type="button" class="k-btn" @click="$emit(\'click\', $event)"><slot /></button>' },
		KIcon: { template: '<i class="k-icon" />' },
		KCheckbox: { template: '<input type="checkbox" class="k-checkbox" />' }
	}

	it('renders virtual tree row error state when window resolution fails, blocks node selection, and recovers on Retry', async () => {
		let failWindow = true
		const serverDp = new CTreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		})
		await serverDp.setPageDataHandler(async (page, size) => {
			if (page === 2 && failWindow) {
				throw new Error('Tree server page 2 failed')
			}
			const start = (page - 1) * size
			return {
				rowCount: 30,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					parentId: null,
					name: `Server Node ${start + i + 1}`
				}))
			}
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const wrapper = mount(KTreeDefault, {
			props: {
				visibleRows: [],
				expandedNodes: new Set<string | number>(),
				toggleNode: vi.fn(),
				dataProvider: serverDp,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 320,
				buffer: 0,
				selectable: true
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()
		expect(wrapper.text()).toContain('Server Node 1')

		const container = wrapper.find('.k-tree-virtual-container')
		container.element.scrollTop = 320
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		const errorNodes = wrapper.findAll('.tree-node.is-error')
		expect(errorNodes.length).toBeGreaterThan(0)
		expect(errorNodes[0].find('.node-content.is-error[role="alert"]').exists()).toBe(true)
		expect(wrapper.text()).toContain('Tree server page 2 failed')

		// Clicking an error node content must not emit select
		await errorNodes[0].find('.node-content.is-error').trigger('click')
		expect(wrapper.emitted('select')).toBeUndefined()

		// Retry recovers cleanly
		failWindow = false
		await errorNodes[0].find('button').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		expect(wrapper.findAll('.tree-node.is-error').length).toBe(0)
		expect(wrapper.text()).toContain('Server Node 11')
		wrapper.unmount()
		warnSpy.mockRestore()
	})

	it('recovers when scrolling away and back and supports custom #error slot on initial failure', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		let failPage2 = true
		const scrollDp = new CTreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		})
		await scrollDp.setPageDataHandler(async (page, size) => {
			if (page === 2 && failPage2) {
				throw new Error('Tree transient error')
			}
			const start = (page - 1) * size
			return {
				rowCount: 30,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					parentId: null,
					name: `Tree Row ${start + i + 1}`
				}))
			}
		})

		const scrollWrapper = mount(KTreeDefault, {
			props: {
				visibleRows: [],
				expandedNodes: new Set<string | number>(),
				toggleNode: vi.fn(),
				dataProvider: scrollDp,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 320,
				buffer: 0
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))

		const container = scrollWrapper.find('.k-tree-virtual-container')
		container.element.scrollTop = 320
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.findAll('.tree-node.is-error').length).toBeGreaterThan(0)

		failPage2 = false
		container.element.scrollTop = 640
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.text()).toContain('Tree Row 21')

		container.element.scrollTop = 320
		await container.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()
		expect(scrollWrapper.findAll('.tree-node.is-error').length).toBe(0)
		expect(scrollWrapper.text()).toContain('Tree Row 11')
		scrollWrapper.unmount()

		let mode: 'fail' | 'empty' = 'fail'
		const serverDp = new CTreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		})
		await serverDp.setPageDataHandler(async () => {
			if (mode === 'fail') {
				throw new Error('Tree initial failure')
			}
			return { rowCount: 0, rows: [] }
		})

		const wrapper = mount(KTreeDefault, {
			props: {
				visibleRows: [],
				expandedNodes: new Set<string | number>(),
				toggleNode: vi.fn(),
				dataProvider: serverDp,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 320
			},
			slots: {
				error: (slotProps: { error: unknown; retry: () => void }) =>
					h('div', { class: 'custom-tree-error' }, [
						h('span', String((slotProps.error as Error)?.message ?? slotProps.error)),
						h('button', { class: 'custom-tree-retry', onClick: slotProps.retry }, 'Retry Tree')
					])
			},
			global: { stubs }
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('.k-tree-error[role="alert"]').exists()).toBe(true)
		expect(wrapper.find('.custom-tree-error').text()).toContain('Tree initial failure')

		mode = 'empty'
		await wrapper.find('.custom-tree-retry').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		expect(wrapper.find('.k-tree-error').exists()).toBe(false)
		wrapper.unmount()
		warnSpy.mockRestore()
	})
})
