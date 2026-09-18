import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, h } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import KProductList from './KProductList.vue'
import KProductListItem from '../KProductListItem/KProductListItem.vue'

describe('KProductList Pagination & Reactivity Unit Tests', () => {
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

		// Changing provider page emits update:currentPage and page-change
		provider.setCurrentPage(2)
		await nextTick()
		await nextTick()

		expect(wrapper.emitted('update:currentPage')).toBeTruthy()
		expect(wrapper.emitted('update:currentPage')?.[0]).toEqual([2])
		expect(wrapper.emitted('page-change')).toBeTruthy()
		expect(wrapper.emitted('page-change')?.[0]).toEqual([2])

		// Setting prop currentPage updates provider
		await wrapper.setProps({ currentPage: 3 })
		await nextTick()
		expect(provider.currentPage).toBe(3)

		// Setting prop pageSize updates provider
		await wrapper.setProps({ pageSize: 4 })
		await nextTick()
		expect(provider.pageSize).toBe(4)
	})
})

