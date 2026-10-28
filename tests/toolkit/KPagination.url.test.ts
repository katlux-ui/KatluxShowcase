import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import KPaginationGlobal from '../../packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.global.vue'
import KDatatableGlobal from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'

// Mock vue-router
const mockQuery = reactive<Record<string, any>>({})
const mockReplace = vi.fn().mockImplementation((options: { query: Record<string, any> }) => {
	Object.keys(mockQuery).forEach(k => delete mockQuery[k])
	Object.assign(mockQuery, options.query)
	return Promise.resolve()
})

vi.mock('vue-router', () => ({
	useRoute: () => ({
		query: mockQuery,
		path: '/users'
	}),
	useRouter: () => ({
		replace: mockReplace
	})
}))

const defaultGlobal = {
	components: {
		KPagination: KPaginationGlobal
	},
	stubs: {
		KGrid: { template: '<div><slot /></div>' },
		KLoader: true,
		KCheckbox: true,
		KBulkActions: true
	}
}

describe('KPagination & KDatatable URL Sync Architecture', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		Object.keys(mockQuery).forEach(k => delete mockQuery[k])
	})

	it('reads initial page from URL query when urlPageParam is set on KPagination', async () => {
		mockQuery.page = '3'

		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

		const wrapper = mount(KPaginationGlobal, {
			props: {
				dataProvider: dp,
				urlPageParam: 'page'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Verified: dp.currentPage was initialized to 3 from URL
		expect(dp.currentPage).toBe(3)
		wrapper.unmount()
	})

	it('updates router.replace with page query when user changes page via KPagination', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

		const wrapper = mount(KPaginationGlobal, {
			props: {
				dataProvider: dp,
				urlPageParam: 'page'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()
		expect(dp.currentPage).toBe(1)

		// Click page 4
		const pageButtons = wrapper.findAll('.page-number')
		const page4Btn = pageButtons.find(b => b.text() === '4')
		if (page4Btn) {
			await page4Btn.trigger('click')
		} else {
			// Trigger via pageClicked directly
			await (wrapper.vm as any).pageClicked(4)
		}
		await wrapper.vm.$nextTick()

		expect(dp.currentPage).toBe(4)
		expect(mockReplace).toHaveBeenCalledWith({
			query: { page: '4' }
		})
		wrapper.unmount()
	})

	it('removes query param from URL when navigating back to page 1', async () => {
		mockQuery.page = '4'
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

		const wrapper = mount(KPaginationGlobal, {
			props: {
				dataProvider: dp,
				urlPageParam: 'page'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()
		expect(dp.currentPage).toBe(4)

		// Navigate to page 1
		await (wrapper.vm as any).pageClicked(1)
		await wrapper.vm.$nextTick()

		expect(dp.currentPage).toBe(1)
		expect(mockReplace).toHaveBeenCalledWith({
			query: {}
		})
		wrapper.unmount()
	})

	it('KDatatable forwards urlPageParam to KPagination in standard paginated mode', async () => {
		mockQuery.myTablePage = '2'
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 40 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: false,
				urlPageParam: 'myTablePage'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Pagination is rendered
		expect(wrapper.findComponent(KPaginationGlobal).exists()).toBe(true)
		expect(dp.currentPage).toBe(2)
		wrapper.unmount()
	})

	it('KDatatable does NOT render KPagination and NEVER calls router.replace during virtual scrolling', async () => {
		mockQuery.page = '1'
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))

		const pageChangeSpy = vi.fn()
		const updatePageSpy = vi.fn()

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				viewportHeight: 400,
				itemHeight: 40,
				urlPageParam: 'page',
				'onPage-change': pageChangeSpy,
				'onUpdate:currentPage': updatePageSpy
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// In virtual mode, KPagination is NOT rendered!
		expect(wrapper.findComponent(KPaginationGlobal).exists()).toBe(false)

		// Scroll down inside the virtual viewport
		const container = wrapper.find('.datatable-container, .k-datatable-wrapper')
		if (container.exists()) {
			container.element.scrollTop = 500
			await container.trigger('scroll')
		}

		await wrapper.vm.$nextTick()

		// Router must NEVER be called by virtual scrolling
		expect(mockReplace).not.toHaveBeenCalled()
		// Page change events must NOT be emitted during virtual scroll
		expect(pageChangeSpy).not.toHaveBeenCalled()
		expect(updatePageSpy).not.toHaveBeenCalled()
		wrapper.unmount()
	})
})
