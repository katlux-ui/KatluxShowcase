import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { clearDeprecationWarnings } from '#toolkit/utils/deprecation'
import KProductList from '#block-ecommerce/components/KProductList/KProductList.vue'
import KProductListItem from '#block-ecommerce/components/KProductListItem/KProductListItem.vue'

describe('KProductList Pagination & Reactivity Unit Tests', () => {
	beforeEach(() => {
		clearDeprecationWarnings()
	})
	it('reactively updates displayed items when provider page changes', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		provider.setData([
			{ id: 1, title: 'Product 1', price: 10 },
			{ id: 2, title: 'Product 2', price: 20 },
			{ id: 3, title: 'Product 3', price: 30 },
			{ id: 4, title: 'Product 4', price: 40 },
		])

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
			},
			slots: {
				default: (props: any) => h('div', { class: 'custom-product-item' }, props.item.title)
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem: { template: '<div class="k-product-list-item-stub" />' },
				}
			}
		})

		await nextTick()

		// Page 1 items
		let items = wrapper.findAll('.custom-product-item')
		expect(items.length).toBe(2)
		expect(items[0].text()).toBe('Product 1')
		expect(items[1].text()).toBe('Product 2')

		// Change to Page 2
		provider.setCurrentPage(2)
		await nextTick()
		await nextTick()

		// Page 2 items should now be rendered!
		items = wrapper.findAll('.custom-product-item')
		expect(items.length).toBe(2)
		expect(items[0].text()).toBe('Product 3')
		expect(items[1].text()).toBe('Product 4')
	})

	it('reactively updates default KProductListItem items when provider page changes', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		provider.setData([
			{ id: 1, title: 'Item A', price: 15 },
			{ id: 2, title: 'Item B', price: 25 },
			{ id: 3, title: 'Item C', price: 35 },
			{ id: 4, title: 'Item D', price: 45 },
		])

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
			},
			global: {
				components: {
					KProductListItem,
				},
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KIcon: { template: '<i class="k-icon-stub" />' },
					KButton: { template: '<button class="k-button-stub"><slot /></button>' },
				}
			}
		})

		await nextTick()

		// Page 1: Item A and Item B
		let titles = wrapper.findAll('.item-title')
		expect(titles.length).toBe(2)
		expect(titles[0].text()).toBe('Item A')
		expect(titles[1].text()).toBe('Item B')

		// Change to Page 2
		provider.setCurrentPage(2)
		await nextTick()
		await nextTick()

		// Page 2: Item C and Item D
		titles = wrapper.findAll('.item-title')
		expect(titles.length).toBe(2)
		expect(titles[0].text()).toBe('Item C')
		expect(titles[1].text()).toBe('Item D')
	})

	it('renders empty state when provider dataset is empty', async () => {
		const provider = new CFlatClientDataProvider()
		provider.setData([])

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				emptyText: 'No products available'
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem: { template: '<div class="k-product-list-item-stub" />' },
				}
			}
		})

		await nextTick()

		const emptyState = wrapper.find('.k-product-empty-state')
		expect(emptyState.exists()).toBe(true)
		expect(emptyState.text()).toContain('No products available')
	})

	it('renders loading skeleton when provider is loading', async () => {
		const provider = new CFlatClientDataProvider()
		provider.loading = true

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				gridColumns: 4
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem: { template: '<div class="k-product-list-item-stub" />' },
				}
			}
		})

		await nextTick()

		const skeletons = wrapper.findAll('.k-product-skeleton-card')
		expect(skeletons.length).toBe(4)
	})

	it('supports two-way binding for currentPage and pageSize', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		provider.setData([
			{ id: 1, title: 'Product 1', price: 10 },
			{ id: 2, title: 'Product 2', price: 20 },
			{ id: 3, title: 'Product 3', price: 30 },
			{ id: 4, title: 'Product 4', price: 40 },
		])

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				currentPage: 1,
				pageSize: 2
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem: { template: '<div class="k-product-list-item-stub" />' },
				}
			}
		})

		await nextTick()

		// Changing provider page emits update:currentPage
		provider.setCurrentPage(2)
		await nextTick()
		await nextTick()

		expect(wrapper.emitted('update:currentPage')).toBeTruthy()
		expect(wrapper.emitted('update:currentPage')?.[0]).toEqual([2])
		expect(wrapper.emitted('page-change')).toBeUndefined()
		expect(wrapper.emitted('update:page')).toBeUndefined()

		// Setting prop currentPage updates provider
		await wrapper.setProps({ currentPage: 3 })
		await nextTick()
		expect(provider.currentPage).toBe(3)

		// Setting prop pageSize updates provider
		await wrapper.setProps({ pageSize: 4 })
		await nextTick()
		expect(provider.pageSize).toBe(4)
	})

	it('forwards canonical @update:currentPage from KPagination without emitting legacy @page-change or @update:page', async () => {
		const canonicalSpy = vi.fn()
		const provider = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		provider.setData([
			{ id: 1, title: 'Product 1', price: 10 },
			{ id: 2, title: 'Product 2', price: 20 },
			{ id: 3, title: 'Product 3', price: 30 },
		])

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				'onUpdate:currentPage': canonicalSpy
			},
			global: {
				stubs: {
					KPagination: {
						template: '<button class="next-page-stub" @click="$emit(\'update:currentPage\', 2)" />'
					},
					KProductListItem: { template: '<div class="k-product-list-item-stub" />' },
				}
			}
		})

		await wrapper.find('.next-page-stub').trigger('click')
		await nextTick()

		expect(canonicalSpy).toHaveBeenCalledWith(2)
		expect(wrapper.emitted('update:currentPage')?.[0]).toEqual([2])
		expect(wrapper.emitted('page-change')).toBeUndefined()
		expect(wrapper.emitted('update:page')).toBeUndefined()
	})

	it('renders virtual scroll window with grid columns via useVirtualDataset', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 10, currentPage: 1 })
		provider.setData(
			Array.from({ length: 24 }, (_, i) => ({
				id: i + 1,
				title: `Product ${i + 1}`,
				price: (i + 1) * 10
			}))
		)

		const wrapper = mount(KProductList, {
			props: {
				dataProvider: provider,
				virtualScroll: true,
				layout: 'grid',
				gridColumns: 3,
				itemHeight: 200,
				viewportHeight: 400,
				buffer: 1
			},
			global: {
				stubs: {
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KProductListItem: {
						props: ['item'],
						template: '<div class="k-product-list-item-stub">{{ item.title }}</div>'
					},
				}
			}
		})

		await nextTick()

		const virtualContainer = wrapper.find('.k-product-virtual-container')
		expect(virtualContainer.exists()).toBe(true)
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// viewportHeight=400 / itemHeight=200 = 2 rows + buffer=1*2 + 1 = 5 rows * 3 columns = 15 items
		const rendered = wrapper.findAll('.k-product-list-item-stub')
		expect(rendered.length).toBeGreaterThan(0)
		expect(rendered.length).toBeLessThan(24)
		expect(rendered[0].text()).toBe('Product 1')
	})
})

