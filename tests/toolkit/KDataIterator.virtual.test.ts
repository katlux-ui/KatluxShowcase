import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import KDataIterator from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.global.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'

describe('KDataIterator Virtualization Unit Tests (TASK-002)', () => {
	const defaultGlobal = {
		stubs: {
			KLoader: { template: '<div class="k-loader-stub" />' },
			KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
			KPagination: { template: '<div class="k-pagination-stub" />' },
			KGrid: { template: '<div class="k-grid-stub"><slot /></div>' }
		}
	}

	it('renders traditional paginated layout with KPagination when virtualScroll is false', async () => {
		const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, title: `Card ${i + 1}` }))
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDataIterator, {
			props: {
				dataProvider: dp,
				virtualScroll: false
			},
			slots: {
				row: (props: any) => h('div', { class: 'custom-card' }, props.row.title)
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Traditional layout: exactly 10 cards rendered and KPagination is present
		const cards = wrapper.findAll('.custom-card')
		expect(cards.length).toBe(10)
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(true)
		expect(wrapper.find('.k-data-iterator-virtual-container').exists()).toBe(false)
	})

	it('mounts virtual container with windowed items and hides KPagination when virtualScroll is true', async () => {
		const items = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, title: `Virtual Card ${i + 1}` }))
		const dp = new CFlatClientDataProvider()
		dp.setData(items)

		const wrapper = mount(KDataIterator, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 50,
				viewportHeight: 400,
				buffer: 3
			},
			slots: {
				row: (props: any) => h('div', { class: 'custom-card' }, props.row.title)
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Virtual container present
		const virtualContainer = wrapper.find('.k-data-iterator-virtual-container')
		expect(virtualContainer.exists()).toBe(true)

		// KPagination must NOT be rendered in virtual mode
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// Out of 5000 items, only ~14 items mounted in DOM (viewport 400 / itemHeight 50 = 8 + 2*buffer 3 = 14)
		const cards = wrapper.findAll('.custom-card')
		expect(cards.length).toBeLessThan(25)
		expect(cards.length).toBeGreaterThanOrEqual(10)

		// Spacers exist
		const topSpacer = wrapper.find('.k-virtual-spacer.is-top')
		const bottomSpacer = wrapper.find('.k-virtual-spacer.is-bottom')
		expect(topSpacer.exists()).toBe(true)
		expect(bottomSpacer.exists()).toBe(true)

		// Container has CSS custom properties
		const styleAttr = virtualContainer.attributes('style')
		expect(styleAttr).toContain('--virtual-spacer-bottom')
		expect(styleAttr).toContain('--virtual-container-height')
	})

	it('handles keyboard navigation down and up', async () => {
		const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, title: `Card ${i + 1}` }))
		const dp = new CFlatClientDataProvider()
		dp.setData(items)

		const wrapper = mount(KDataIterator, {
			props: {
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 50,
				viewportHeight: 300
			},
			slots: {
				row: (props: any) => h('div', { class: 'custom-card' }, props.row.title)
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		const virtualContainer = wrapper.find('.k-data-iterator-virtual-container')
		expect(virtualContainer.exists()).toBe(true)

		// Trigger keyboard arrow down
		await virtualContainer.trigger('keydown', { key: 'ArrowDown' })
		// Trigger keyboard arrow up
		await virtualContainer.trigger('keydown', { key: 'ArrowUp' })
	})
})
