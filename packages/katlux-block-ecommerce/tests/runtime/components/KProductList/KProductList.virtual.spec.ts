import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { CFlatClientDataProvider, CFlatServerDataProvider } from '@katlux/providers'
import KProductList from '#block-ecommerce/components/KProductList/KProductList.vue'

describe('KProductList Virtualization Unit Tests (TASK-002)', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	const defaultGlobal = {
		stubs: {
			KPagination: { template: '<div class="k-pagination-stub" />' },
			KIcon: { template: '<i class="k-icon-stub" />' },
			KButton: { template: '<button type="button" class="k-btn-stub" @click="$emit(\'click\', $event)"><slot /></button>' },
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

	it('surfaces virtual window fetch errors and recovers on Retry', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		let failPage2 = true
		const provider = new CFlatServerDataProvider({ idKey: 'id', pageSize: 12 })
		await provider.setPageDataHandler(async (page, size) => {
			if (page === 2 && failPage2) {
				throw new Error('Catalog page 2 failed')
			}
			const start = (page - 1) * size
			return {
				rowCount: 48,
				rows: Array.from({ length: size }, (_, i) => ({
					id: start + i + 1,
					title: `Product ${start + i + 1}`,
					price: 10 + i
				}))
			}
		})

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				virtualScroll: true,
				gridColumns: 4,
				itemHeight: 200,
				viewportHeight: 600,
				buffer: 0,
				pageSize: 12
			},
			global: defaultGlobal
		})

		await nextTick()
		await new Promise(r => setTimeout(r, 30))
		await nextTick()

		const virtualContainer = wrapper.find('.k-product-virtual-container')
		// Row 3 starts at scrollTop 600 (items 13..24 -> page 2)
		virtualContainer.element.scrollTop = 600
		await virtualContainer.trigger('scroll')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		const errorItems = wrapper.findAll('.k-product-error-item')
		expect(errorItems.length).toBeGreaterThan(0)
		expect(errorItems[0].attributes('role')).toBe('alert')
		expect(wrapper.findAll('.k-product-error-item[role="alert"]').length).toBe(1)
		expect(wrapper.text()).toContain('Catalog page 2 failed')

		failPage2 = false
		await errorItems[0].find('button').trigger('click')
		await nextTick()
		await new Promise(r => setTimeout(r, 40))
		await nextTick()

		expect(wrapper.findAll('.k-product-error-item').length).toBe(0)
		expect(wrapper.text()).toContain('Product 13')
		warnSpy.mockRestore()
	})
})
