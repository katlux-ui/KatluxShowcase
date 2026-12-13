import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import KPaginationGlobal from '#toolkit/components/KPagination/KPagination.global.vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

// Mock vue-router
const mockQuery = reactive<Record<string, any>>({})
const mockReplace = vi.fn().mockImplementation((options: { query: Record<string, any> }) => {
	Object.keys(mockQuery).forEach(k => Reflect.deleteProperty(mockQuery, k))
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
		Object.keys(mockQuery).forEach(k => Reflect.deleteProperty(mockQuery, k))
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

		const updatePageSpy = vi.fn()

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				viewportHeight: 400,
				itemHeight: 40,
				urlPageParam: 'page',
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
		// Page update events must NOT be emitted during virtual scroll
		expect(updatePageSpy).not.toHaveBeenCalled()
		wrapper.unmount()
	})

	it('mounting external KPagination alongside virtual-scrolling KDatatable keeps dp.currentPage invariant (1) and never triggers router.replace across pages 1..10 (BUG-049)', async () => {
		mockQuery.page = '1'
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))

		const setCurrentPageSpy = vi.spyOn(dp, 'setCurrentPage')

		// 1. Mount external KPagination linked to dp
		const paginationWrapper = mount(KPaginationGlobal, {
			props: {
				dataProvider: dp,
				urlPageParam: 'page'
			},
			global: defaultGlobal
		})

		// 2. Mount virtual-scrolling KDatatable linked to same dp
		const tableWrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				viewportHeight: 400,
				itemHeight: 40
			},
			global: defaultGlobal
		})

		await tableWrapper.vm.$nextTick()
		await paginationWrapper.vm.$nextTick()

		expect(dp.currentPage).toBe(1)
		expect(setCurrentPageSpy).not.toHaveBeenCalled()
		expect(mockReplace).not.toHaveBeenCalled()

		// 3. Scroll across virtual pages 1..10 inside the datatable
		const container = tableWrapper.find('.datatable-container, .k-datatable-wrapper')
		expect(container.exists()).toBe(true)

		for (let p = 1; p <= 10; p++) {
			container.element.scrollTop = (p - 1) * 10 * 40
			await container.trigger('scroll')
			await tableWrapper.vm.$nextTick()
			await new Promise(resolve => setTimeout(resolve, 25))
			await tableWrapper.vm.$nextTick()
			await paginationWrapper.vm.$nextTick()

			// dp.currentPage MUST remain invariant throughout virtual scrolling
			expect(dp.currentPage).toBe(1)
		}

		// Virtual scrolling must NEVER invoke setCurrentPage or trigger external URL replace
		expect(setCurrentPageSpy).not.toHaveBeenCalled()
		expect(mockReplace).not.toHaveBeenCalled()

		tableWrapper.unmount()
		paginationWrapper.unmount()
	})

	describe('Keyboard Interaction', () => {
		it('exposes focusable pagination buttons with aria-current and handles keydown without spurious page jumps', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			dp.setData(Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

			const wrapper = mount(KPaginationGlobal, {
				attachTo: document.body,
				props: {
					dataProvider: dp,
					maxVisiblePages: 5
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const nav = wrapper.find('nav[aria-label="Pagination Navigation"]')
			expect(nav.exists()).toBe(true)

			const page1Btn = wrapper.find('button[aria-label="Page 1"]')
			const page2Btn = wrapper.find('button[aria-label="Page 2"]')
			const nextBtn = wrapper.find('button[aria-label="Next Page"]')
			const lastBtn = wrapper.find('button[aria-label="Go to Page 10"]')

			expect(page1Btn.exists()).toBe(true)
			expect(page1Btn.attributes('aria-current')).toBe('page')
			expect(page2Btn.attributes('aria-current')).toBeUndefined()
			expect(nextBtn.exists()).toBe(true)
			expect(lastBtn.exists()).toBe(true)

			;(page1Btn.element as HTMLElement).focus()
			expect(document.activeElement).toBe(page1Btn.element)

			// Non-activation navigation keys do not mutate currentPage directly on button elements
			for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'PageUp', 'PageDown', 'Escape']) {
				await page1Btn.trigger('keydown', { key })
			}
			expect(dp.currentPage).toBe(1)

			// Activating next and last/first buttons transitions pages and updates aria-current
			await nextBtn.trigger('click')
			await wrapper.vm.$nextTick()
			expect(dp.currentPage).toBe(2)
			expect(wrapper.emitted('update:currentPage')?.at(-1)).toEqual([2])
			expect(wrapper.emitted('change')?.at(-1)).toEqual([2])
			expect(wrapper.find('button[aria-label="Page 2"]').attributes('aria-current')).toBe('page')

			await lastBtn.trigger('click')
			await wrapper.vm.$nextTick()
			expect(dp.currentPage).toBe(10)
			expect(wrapper.find('button[aria-label="Go to Page 1"]').exists()).toBe(true)
			expect(wrapper.find('button[aria-label="Previous Page"]').exists()).toBe(true)

			await wrapper.find('button[aria-label="Go to Page 1"]').trigger('click')
			await wrapper.vm.$nextTick()
			expect(dp.currentPage).toBe(1)

			wrapper.unmount()
		})

		it('forwards keydown events on URL-backed pagination controls without triggering router.replace', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			dp.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

			const onKeydown = vi.fn()
			const wrapper = mount(KPaginationGlobal, {
				props: {
					dataProvider: dp,
					urlPageParam: 'page'
				},
				attrs: {
					onKeydown
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const page2Control = wrapper.find('[aria-label="Page 2"]')
			expect(page2Control.exists()).toBe(true)

			const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Enter', ' ', 'Escape']
			for (const key of keys) {
				await page2Control.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(dp.currentPage).toBe(1)
			expect(mockReplace).not.toHaveBeenCalled()

			wrapper.unmount()
		})
	})
})
