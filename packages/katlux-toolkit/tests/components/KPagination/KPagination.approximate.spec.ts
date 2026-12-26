import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import type { IRowCountMeta } from '@katlux/providers'
import KPaginationGlobal from '#toolkit/components/KPagination/KPagination.global.vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KPaginationModern from '#preset-modern/components/KPagination/KPagination.vue'
import { useKPaginationLogic } from '#toolkit/components/KPagination/KPagination.logic'

function createSubscribableMockProvider(initial: {
	rows?: Array<Record<string, unknown>>
	rowCount?: number
	pageSize?: number
	currentPage?: number
	rowCountMeta?: IRowCountMeta | null
}) {
	const listeners = new Set<() => void>()
	const setCurrentPageSpy = vi.fn()
	const state = {
		pageData: initial.rows ?? [],
		rowCount: initial.rowCount ?? 0,
		pageSize: initial.pageSize ?? 10,
		currentPage: initial.currentPage ?? 1,
		loading: false,
		initialLoad: false,
		error: null as unknown,
		filter: null,
		sortList: [],
		fields: ['id', 'name'],
		rowCountMeta: initial.rowCountMeta ?? null,
		isRowCountApproximate: initial.rowCountMeta?.accuracy === 'approximate'
	}

	const provider = {
		get pageData() { return state.pageData },
		get rowCount() { return state.rowCount },
		get pageSize() { return state.pageSize },
		get currentPage() { return state.currentPage },
		get loading() { return state.loading },
		get initialLoad() { return state.initialLoad },
		get error() { return state.error },
		get filter() { return state.filter },
		get sortList() { return state.sortList },
		get fields() { return state.fields },
		get rowCountMeta() { return state.rowCountMeta },
		get isRowCountApproximate() { return state.isRowCountApproximate },
		setCurrentPage(page: number) {
			setCurrentPageSpy(page)
			state.currentPage = page
			listeners.forEach((fn) => fn())
		},
		setPageSize(size: number) {
			state.pageSize = size
			listeners.forEach((fn) => fn())
		},
		subscribe(listener: () => void) {
			listeners.add(listener)
			return () => { listeners.delete(listener) }
		},
		updateState(patch: Partial<typeof state>) {
			Object.assign(state, patch)
			state.isRowCountApproximate = state.rowCountMeta?.accuracy === 'approximate'
			listeners.forEach((fn) => fn())
		},
		setCurrentPageSpy
	}

	return provider
}

const kButtonStub = {
	props: ['size', 'variant', 'type', 'href', 'disabled'],
	template: '<button class="k-btn-stub" :disabled="disabled"><slot /></button>'
}

describe('KPagination', () => {
	it('never exposes an unverified fixed last page or enabled Last button while rowCount is approximate', () => {
		const dp = createSubscribableMockProvider({
			rowCount: 137,
			pageSize: 10,
			currentPage: 1,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 10,
				upperBound: 137,
				hasMore: true,
				refillCapped: false,
				refillPagesFetched: 1
			}
		})

		const wrapper = mount(KPaginationGlobal, {
			props: { dataProvider: dp as never, maxVisiblePages: 5 },
			global: { stubs: { KButton: kButtonStub } }
		})

		expect(wrapper.find('nav[aria-label="Pagination Navigation"]').exists()).toBe(true)
		expect(wrapper.find('li.nav-last').exists()).toBe(false)
		expect(wrapper.find('li.last-ellipsis').exists()).toBe(false)

		const pageButtons = wrapper.findAll('li.nav-page .k-btn-stub').map((b) => b.text().trim())
		expect(pageButtons).toEqual(['1'])

		const logic = useKPaginationLogic({ dataProvider: dp as never, maxVisiblePages: 5 })
		expect(logic.totalPages.value).toBe(1)
		expect(logic.showLastEllipsis.value).toBe(false)

		logic.goToLast()
		expect(dp.setCurrentPageSpy).not.toHaveBeenCalled()

		logic.pageClicked(14)
		expect(dp.setCurrentPageSpy).not.toHaveBeenCalled()
	})

	it('labels approximate totals as N+ and switches to exact totals and page count once exhausted', async () => {
		const dp = createSubscribableMockProvider({
			rowCount: 73,
			pageSize: 10,
			currentPage: 1,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 10,
				upperBound: 73,
				hasMore: true,
				refillCapped: false,
				refillPagesFetched: 2
			}
		})

		const wrapper = mount(KPaginationGlobal, {
			props: { dataProvider: dp as never, maxVisiblePages: 5 },
			global: { stubs: { KButton: kButtonStub } }
		})

		const totalBadge = wrapper.find('.pagination-total')
		expect(totalBadge.exists()).toBe(true)
		expect(totalBadge.attributes('data-accuracy')).toBe('approximate')
		expect(totalBadge.text()).toBe('10+')
		expect(wrapper.find('li.nav-next').exists()).toBe(true)

		// Click Next -> advances to page 2 while still approximate
		await wrapper.find('li.nav-next .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledWith(2)

		dp.updateState({
			currentPage: 2,
			rowCount: 46,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 20,
				upperBound: 46,
				hasMore: true,
				refillCapped: false,
				refillPagesFetched: 2
			}
		})
		await nextTick()

		expect(wrapper.find('.pagination-total').text()).toBe('20+')
		expect(wrapper.findAll('li.nav-page .k-btn-stub').map((b) => b.text().trim())).toEqual(['1', '2'])
		expect(wrapper.find('li.nav-last').exists()).toBe(false)
		expect(wrapper.find('li.nav-next').exists()).toBe(true)

		// Stream exhausts on page 3 -> exact count of 22 (3 pages)
		dp.updateState({
			currentPage: 3,
			rowCount: 22,
			rowCountMeta: {
				accuracy: 'exact',
				verifiedCount: 22,
				upperBound: 22,
				hasMore: false,
				refillCapped: false,
				refillPagesFetched: 1
			}
		})
		await nextTick()

		const exactBadge = wrapper.find('.pagination-total')
		expect(exactBadge.exists()).toBe(true)
		expect(exactBadge.attributes('data-accuracy')).toBe('exact')
		expect(exactBadge.text()).toBe('22')
		expect(wrapper.findAll('li.nav-page .k-btn-stub').map((b) => b.text().trim())).toEqual(['1', '2', '3'])
		expect(wrapper.find('li.nav-next').exists()).toBe(false)
	})

	it('keeps Next enabled while hasMore is true and surfaces Continue loading when refillCapped is true', async () => {
		const dp = createSubscribableMockProvider({
			rowCount: 73,
			pageSize: 10,
			currentPage: 1,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 3,
				upperBound: 73,
				hasMore: true,
				refillCapped: true,
				refillPagesFetched: 3
			}
		})

		const wrapper = mount(KPaginationGlobal, {
			props: { dataProvider: dp as never },
			global: { stubs: { KButton: kButtonStub } }
		})

		// Even on page 1 with 3 verified rows (< pageSize), nav is rendered with 3+, Next, and Continue loading
		expect(wrapper.find('nav[aria-label="Pagination Navigation"]').exists()).toBe(true)
		expect(wrapper.find('.pagination-total').text()).toBe('3+')
		expect(wrapper.find('li.nav-next').exists()).toBe(true)
		expect(wrapper.find('li.nav-load-more').exists()).toBe(true)
		expect(wrapper.find('li.nav-load-more .k-btn-stub').text()).toBe('Continue loading')

		// Clicking Continue loading resumes the current page on the provider and emits load-more
		await wrapper.find('li.nav-load-more .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledWith(1)
		expect(wrapper.emitted('load-more')).toHaveLength(1)

		// Clicking Next advances to page 2 while hasMore is true
		await wrapper.find('li.nav-next .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledWith(2)
	})

	it('preserves exact pagination behavior for providers without rowCountMeta (null regression)', async () => {
		const dp = createSubscribableMockProvider({
			rowCount: 150,
			pageSize: 10,
			currentPage: 1,
			rowCountMeta: null
		})

		const wrapper = mount(KPaginationGlobal, {
			props: { dataProvider: dp as never, maxVisiblePages: 5 },
			global: { stubs: { KButton: kButtonStub } }
		})

		expect(wrapper.find('.pagination-total').exists()).toBe(false)
		expect(wrapper.find('li.nav-load-more').exists()).toBe(false)
		expect(wrapper.find('li.nav-last').exists()).toBe(true)
		expect(wrapper.find('li.nav-last .k-btn-stub').text()).toBe('15')

		await wrapper.find('li.nav-last .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledWith(15)
	})

	it('renders approximate totals and Continue loading in modern preset and supports custom slots', async () => {
		const continueLoading = vi.fn()
		const modernWrapper = mount(KPaginationModern, {
			props: {
				currentPage: 1,
				totalPages: 1,
				getPageHref: () => undefined,
				visiblePages: [1],
				showPrevButton: false,
				showNextButton: true,
				showFirstEllipsis: false,
				showLastEllipsis: false,
				pageClicked: vi.fn(),
				goToPrev: vi.fn(),
				goToNext: vi.fn(),
				goToFirst: vi.fn(),
				goToLast: vi.fn(),
				isApproximate: true,
				hasMore: true,
				isRefillCapped: true,
				verifiedCount: 6,
				showPagination: true,
				showTotalLabel: true,
				totalCountLabel: '6+',
				continueLoading
			},
			global: { stubs: { KButton: kButtonStub } }
		})

		expect(modernWrapper.find('nav.k-pagination-modern').exists()).toBe(true)
		expect(modernWrapper.find('.pagination-total').text()).toBe('6+')
		expect(modernWrapper.find('li.nav-last').exists()).toBe(false)
		expect(modernWrapper.find('li.nav-load-more').exists()).toBe(true)

		await modernWrapper.find('li.nav-load-more .k-btn-stub').trigger('click')
		expect(continueLoading).toHaveBeenCalledTimes(1)

		// Verify slot forwarding via KPaginationGlobal
		const slotMeta = reactive<IRowCountMeta>({
			accuracy: 'approximate',
			verifiedCount: 4,
			upperBound: 50,
			hasMore: true,
			refillCapped: true,
			refillPagesFetched: 3
		})
		const slotWrapper = mount(KPaginationGlobal, {
			props: {
				currentPage: 1,
				pageSize: 10,
				totalItems: 50,
				rowCountMeta: slotMeta
			},
			slots: {
				total: '<span class="custom-total">Custom {{ params.totalCountLabel }}</span>',
				'refill-capped': '<button class="custom-more" @click="params.continueLoading()">More</button>'
			},
			global: { stubs: { KButton: kButtonStub } }
		})

		expect(slotWrapper.find('.custom-total').exists()).toBe(true)
		expect(slotWrapper.find('.custom-more').exists()).toBe(true)
		await slotWrapper.find('.custom-more').trigger('click')
		expect(slotWrapper.emitted('load-more')).toHaveLength(1)
	})

	it('wires rowCountMeta and Continue loading through KDatatable for short and empty capped pages', async () => {
		const dp = createSubscribableMockProvider({
			rows: [
				{ id: 1, name: 'Match 1' },
				{ id: 2, name: 'Match 2' },
				{ id: 3, name: 'Match 3' }
			],
			rowCount: 73,
			pageSize: 10,
			currentPage: 1,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 3,
				upperBound: 73,
				hasMore: true,
				refillCapped: true,
				refillPagesFetched: 3
			}
		})

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp as never,
				visibleFields: ['id', 'name']
			},
			global: {
				components: {
					KPagination: KPaginationGlobal
				},
				stubs: {
					KButton: kButtonStub,
					KLoader: true,
					KGrid: { template: '<div><slot /></div>' },
					KIcon: true,
					KTooltip: { template: '<div><slot /></div>' },
					KCheckbox: true,
					KBulkActions: true
				}
			}
		})

		expect(wrapper.find('.pagination-total').text()).toBe('3+')
		expect(wrapper.find('li.nav-last').exists()).toBe(false)
		expect(wrapper.find('li.nav-load-more').exists()).toBe(true)

		// Clicking Continue loading in KDatatable pagination calls setCurrentPage(1) on provider
		await wrapper.find('li.nav-load-more .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledWith(1)

		// Empty capped refill page shows capped refill prompt instead of implying end of data
		dp.updateState({
			pageData: [],
			rowCount: 115,
			rowCountMeta: {
				accuracy: 'approximate',
				verifiedCount: 0,
				upperBound: 115,
				hasMore: true,
				refillCapped: true,
				refillPagesFetched: 1
			}
		})
		await nextTick()

		expect(wrapper.find('.k-refill-capped-state').exists()).toBe(true)
		expect(wrapper.find('.k-refill-capped-message').text()).toBe('More results may be available')
		await wrapper.find('.k-refill-capped-state .k-btn-stub').trigger('click')
		expect(dp.setCurrentPageSpy).toHaveBeenCalledTimes(2)
		expect(dp.setCurrentPageSpy).toHaveBeenLastCalledWith(1)
	})
})
