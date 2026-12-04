import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import KDataIterator from '#toolkit/components/KDatatable/KDataIterator.global.vue'
import KDataIteratorDefault from '#toolkit/presets/default/components/KDataIterator/KDataIterator.vue'

describe('KDataIterator Layout & Grid Column Toggle (BUG-086)', () => {
	const defaultStubs = {
		KLoader: { template: '<div class="k-loader-stub" />' },
		KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
		KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
		KPagination: { template: '<div class="k-pagination-stub" />' },
		KButton: {
			props: ['type', 'size'],
			template: '<button class="KButton" :class="type" v-bind="$attrs"><slot /></button>'
		}
	}

	const createItems = (count: number) =>
		Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }))

	it('hides layout toggle toolbar by default and renders it when showLayoutToggle is true', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 12 })
		await dp.setData(createItems(12))

		const withoutToggle = mount(KDataIterator, {
			props: { dataProvider: dp },
			slots: { row: (p: any) => h('div', { class: 'card-item' }, p.row.name) },
			global: { stubs: defaultStubs }
		})

		expect(withoutToggle.find('.k-data-iterator-toolbar').exists()).toBe(false)
		expect(withoutToggle.find('.k-data-iterator').classes()).toContain('is-list')
		expect(withoutToggle.find('.k-data-iterator').classes()).not.toContain('is-grid')

		const withToggle = mount(KDataIterator, {
			props: { dataProvider: dp, showLayoutToggle: true, columns: 3 },
			slots: { row: (p: any) => h('div', { class: 'card-item' }, p.row.name) },
			global: { stubs: defaultStubs }
		})

		const toolbar = withToggle.find('.k-data-iterator-toolbar')
		expect(toolbar.exists()).toBe(true)
		expect(toolbar.attributes('role')).toBe('group')

		const listBtn = toolbar.find('button[aria-label*="List" i]')
		const gridBtn = toolbar.find('button[aria-label*="Grid" i]')
		expect(listBtn.exists()).toBe(true)
		expect(gridBtn.exists()).toBe(true)
		expect(listBtn.attributes('aria-pressed')).toBe('true')
		expect(gridBtn.attributes('aria-pressed')).toBe('false')
	})

	it('switches between list and 3-column grid views on toggle click and emits update:layout', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 12 })
		await dp.setData(createItems(15))

		const wrapper = mount(KDataIterator, {
			props: {
				dataProvider: dp,
				columns: 3,
				showLayoutToggle: true
			},
			slots: {
				row: (p: any) => h('div', { class: 'card-item' }, p.row.name)
			},
			global: { stubs: defaultStubs }
		})

		await nextTick()

		const root = wrapper.find('.k-data-iterator')
		expect(root.classes()).toContain('is-list')
		expect(root.attributes('style')).toContain('--k-data-iterator-columns: 3')
		expect(wrapper.findAll('.k-data-item')).toHaveLength(12)

		const gridBtn = wrapper.find('.k-data-iterator-toolbar button[aria-label*="Grid" i]')
		await gridBtn.trigger('click')
		await nextTick()

		expect(root.classes()).toContain('is-grid')
		expect(root.classes()).not.toContain('is-list')
		expect(wrapper.find('.k-data-iterator-items').classes()).toContain('is-grid')
		expect(gridBtn.attributes('aria-pressed')).toBe('true')
		expect(wrapper.emitted('update:layout')?.[0]).toEqual(['grid'])

		const listBtn = wrapper.find('.k-data-iterator-toolbar button[aria-label*="List" i]')
		await listBtn.trigger('click')
		await nextTick()

		expect(root.classes()).toContain('is-list')
		expect(wrapper.emitted('update:layout')?.[1]).toEqual(['list'])
	})

	it('clamps invalid or negative columns to fallback 3 and accepts positive numeric/string columns', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 6 })
		await dp.setData(createItems(6))

		const invalidCols = mount(KDataIteratorDefault, {
			props: { dataProvider: dp, layout: 'grid', columns: -2 },
			global: { stubs: defaultStubs }
		})
		expect(invalidCols.find('.k-data-iterator').attributes('style')).toContain('--k-data-iterator-columns: 3')

		const zeroCols = mount(KDataIteratorDefault, {
			props: { dataProvider: dp, layout: 'grid', columns: 0 },
			global: { stubs: defaultStubs }
		})
		expect(zeroCols.find('.k-data-iterator').attributes('style')).toContain('--k-data-iterator-columns: 3')

		const stringCols = mount(KDataIteratorDefault, {
			props: { dataProvider: dp, layout: 'grid', columns: '4' },
			global: { stubs: defaultStubs }
		})
		expect(stringCols.find('.k-data-iterator').attributes('style')).toContain('--k-data-iterator-columns: 4')
	})

	it('syncs external v-model:layout prop updates and renders .k-data-item in virtualScroll mode', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		await dp.setData(createItems(30))

		const wrapper = mount(KDataIterator, {
			props: {
				dataProvider: dp,
				layout: 'list',
				columns: 3,
				virtualScroll: true,
				itemHeight: 60,
				viewportHeight: 300
			},
			slots: {
				row: (p: any) => h('div', { class: 'virtual-card' }, p.row.name)
			},
			global: { stubs: defaultStubs }
		})

		await nextTick()
		expect(wrapper.find('.k-data-iterator').classes()).toContain('is-list')
		expect(wrapper.findAll('.k-data-item').length).toBeGreaterThan(0)

		await wrapper.setProps({ layout: 'grid' })
		await nextTick()
		expect(wrapper.find('.k-data-iterator').classes()).toContain('is-grid')
		expect(wrapper.find('.k-data-iterator-items').classes()).toContain('is-grid')
	})

	describe('Keyboard Interaction', () => {
		it('scrolls virtual container on ArrowDown and ArrowUp and clamps at 0', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(createItems(30))

			const wrapper = mount(KDataIterator, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 50,
					gap: 12,
					viewportHeight: 300
				},
				slots: {
					row: (p: any) => h('div', { class: 'virtual-card' }, p.row.name)
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()

			const container = wrapper.find('.k-data-iterator-virtual-container')
			expect(container.exists()).toBe(true)
			expect(container.attributes('tabindex')).toBe('0')
			expect(container.attributes('role')).toBe('feed')

			const el = container.element as HTMLElement
			expect(el.scrollTop).toBe(0)

			await container.trigger('keydown', { key: 'ArrowDown' })
			expect(el.scrollTop).toBe(62)

			await container.trigger('keydown', { key: 'ArrowDown' })
			expect(el.scrollTop).toBe(124)

			await container.trigger('keydown', { key: 'ArrowUp' })
			expect(el.scrollTop).toBe(62)

			await container.trigger('keydown', { key: 'ArrowUp' })
			expect(el.scrollTop).toBe(0)

			// Clamps at 0 when pressing ArrowUp at top
			await container.trigger('keydown', { key: 'ArrowUp' })
			expect(el.scrollTop).toBe(0)
		})

		it('uses fallback pitch step when itemHeight is a function in virtual mode', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(createItems(20))

			const wrapper = mount(KDataIterator, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: (_row: any, idx: number) => (idx % 2 === 0 ? 40 : 80),
					gap: 8,
					viewportHeight: 240
				},
				slots: {
					row: (p: any) => h('div', { class: 'virtual-card' }, p.row.name)
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()

			const container = wrapper.find('.k-data-iterator-virtual-container')
			const el = container.element as HTMLElement

			await container.trigger('keydown', { key: 'ArrowDown' })
			expect(el.scrollTop).toBe(68)

			await container.trigger('keydown', { key: 'ArrowUp' })
			expect(el.scrollTop).toBe(0)
		})

		it('leaves scrollTop unchanged on non-arrow keys and preserves toolbar button keydown forwarding', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(createItems(20))

			const wrapper = mount(KDataIterator, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					showLayoutToggle: true,
					itemHeight: 60,
					gap: 10,
					viewportHeight: 300
				},
				slots: {
					row: (p: any) => h('div', { class: 'virtual-card' }, p.row.name)
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()

			const container = wrapper.find('.k-data-iterator-virtual-container')
			const el = container.element as HTMLElement
			await container.trigger('keydown', { key: 'ArrowDown' })
			expect(el.scrollTop).toBe(70)

			for (const key of ['Home', 'End', 'PageUp', 'PageDown', 'Enter', ' ', 'Escape']) {
				await container.trigger('keydown', { key })
			}
			expect(el.scrollTop).toBe(70)

			const gridBtn = wrapper.find('.k-data-iterator-toolbar button[aria-label*="Grid" i]')
			expect(gridBtn.exists()).toBe(true)
			await gridBtn.trigger('keydown', { key: 'Enter' })
			expect(wrapper.emitted('update:layout')).toBeUndefined()
		})
	})
})

