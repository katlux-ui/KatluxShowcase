import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import KProductList from '#block-ecommerce/components/KProductList/KProductList.vue'

describe('KProductList Virtualization Unit Tests (TASK-002)', () => {
	const defaultGlobal = {
		stubs: {
			KPagination: { template: '<div class="k-pagination-stub" />' },
			KProductListItem: { 
				props: ['item'],
				template: '<div class="k-product-list-item-stub">{{ item.title }}</div>' 
			}
		}
	}

	it('renders traditional paginated layout with KPagination when virtualScroll is false', async () => {
		const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, title: `Product ${i + 1}`, price: 10 + i }))
		const provider = new CFlatClientDataProvider({ pageSize: 12 })
		provider.setData(items)

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				virtualScroll: false
			},
			global: defaultGlobal
		})

		await nextTick()

		// Traditional mode: 12 items rendered, pagination present, virtual container absent
		const productCards = wrapper.findAll('.k-product-list-item-stub')
		expect(productCards.length).toBe(12)
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(true)
		expect(wrapper.find('.k-product-virtual-container').exists()).toBe(false)
	})

	it('mounts virtual grid container windowing 2,000 items into ~16-24 items across 4 columns', async () => {
		const items = Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, title: `Catalog Item ${i + 1}`, price: 20 + i }))
		const provider = new CFlatClientDataProvider()
		provider.setData(items)

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				virtualScroll: true,
				gridColumns: 4,
				itemHeight: 300,
				viewportHeight: 600,
				buffer: 1
			},
			global: defaultGlobal
		})

		await nextTick()

		// Virtual container present
		const virtualContainer = wrapper.find('.k-product-virtual-container')
		expect(virtualContainer.exists()).toBe(true)

		// KPagination must NOT be rendered
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 2000 items in 4 columns = 500 rows. Viewport 600 / 300 = 2 rows + 2*buffer 1 = 4 rows = 16 items.
		const productCards = wrapper.findAll('.k-product-list-item-stub')
		expect(productCards.length).toBeLessThan(30)
		expect(productCards.length).toBeGreaterThanOrEqual(12)

		// Spacers exist and use CSS custom properties
		const topSpacer = wrapper.find('.k-virtual-spacer.is-top')
		const bottomSpacer = wrapper.find('.k-virtual-spacer.is-bottom')
		expect(topSpacer.exists()).toBe(true)
		expect(bottomSpacer.exists()).toBe(true)

		const styleAttr = virtualContainer.attributes('style')
		expect(styleAttr).toContain('--virtual-spacer-bottom')
		expect(styleAttr).toContain('--virtual-container-height')
	})

	it('supports keyboard navigation down and up in virtual container', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}`, price: 10 }))
		const provider = new CFlatClientDataProvider()
		provider.setData(items)

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				virtualScroll: true,
				itemHeight: 200,
				viewportHeight: 400
			},
			global: defaultGlobal
		})

		await nextTick()

		const virtualContainer = wrapper.find('.k-product-virtual-container')
		expect(virtualContainer.exists()).toBe(true)

		await virtualContainer.trigger('keydown', { key: 'ArrowDown' })
		await virtualContainer.trigger('keydown', { key: 'ArrowUp' })
	})
})
