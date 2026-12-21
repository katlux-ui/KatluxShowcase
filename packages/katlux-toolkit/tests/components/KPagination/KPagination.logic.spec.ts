import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { useKPaginationLogic } from '#toolkit/components/KPagination/KPagination.logic'
import KPaginationGlobal from '#toolkit/components/KPagination/KPagination.global.vue'
import { defineComponent, h, reactive, ref, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const mockQuery = reactive<Record<string, any>>({})
const mockReplace = vi.fn().mockImplementation((options: { query: Record<string, any> }) => {
	Object.keys(mockQuery).forEach(k => Reflect.deleteProperty(mockQuery, k))
	Object.assign(mockQuery, options.query)
	return Promise.resolve()
})

vi.mock('vue-router', () => ({
	useRoute: () => ({
		query: mockQuery,
		path: '/items'
	}),
	useRouter: () => ({
		replace: mockReplace
	})
}))

describe('useKPaginationLogic', () => {
  describe('useKPaginationLogic Unit Tests & Edge Cases', () => {
  	const createMockProvider = (rowCount = 50, pageSize = 10, currentPage = 1) => {
  		let current = currentPage
  		return {
  			rowCount,
  			pageSize,
  			get currentPage() { return current },
  			set currentPage(val: number) { current = val },
  			setCurrentPage(val: number) { current = val }
  		} as any
  	}

  	it('calculates totalPages accurately', () => {
  		const dp = createMockProvider(45, 10)
  		const { totalPages } = useKPaginationLogic({ dataProvider: dp })

  		expect(totalPages.value).toBe(5)
  	})

  	it('navigates next, prev, first, and last correctly', () => {
  		const dp = createMockProvider(50, 10, 1)
  		const { goToNext, goToPrev, goToFirst, goToLast } = useKPaginationLogic({ dataProvider: dp })

  		goToNext()
  		expect(dp.currentPage).toBe(2)

  		goToPrev()
  		expect(dp.currentPage).toBe(1)

  		goToLast()
  		expect(dp.currentPage).toBe(5)

  		goToFirst()
  		expect(dp.currentPage).toBe(1)
  	})

  	it('edge case: prevents navigating past totalPages limit', () => {
  		const dp = createMockProvider(50, 10, 5) // page 5 of 5
  		const { goToNext } = useKPaginationLogic({ dataProvider: dp })

  		goToNext()
  		expect(dp.currentPage).toBe(5) // Clamped
  	})

  	it('edge case: prevents navigating below page 1', () => {
  		const dp = createMockProvider(50, 10, 1)
  		const { goToPrev } = useKPaginationLogic({ dataProvider: dp })

  		goToPrev()
  		expect(dp.currentPage).toBe(1) // Clamped
  	})

  	it('works in standalone mode without dataProvider and emits page updates', () => {
  		const emitFn = vi.fn()
  		const { totalPages, currentPage, goToNext, pageClicked } = useKPaginationLogic({
  			totalItems: 35,
  			pageSize: 10,
  			modelValue: 1
  		}, emitFn as any)

  		expect(totalPages.value).toBe(4)
  		expect(currentPage.value).toBe(1)

  		goToNext()
  		expect(emitFn).toHaveBeenCalledWith('update:modelValue', 2)
  		expect(emitFn).toHaveBeenCalledWith('update:currentPage', 2)

  		pageClicked(3)
  		expect(emitFn).toHaveBeenCalledWith('update:modelValue', 3)
  	})
  })

  describe('useKPaginationLogic branch coverage', () => {
  	it('handles standalone pagination without dataProvider', async () => {
  		const emit = vi.fn()
  		const props = reactive({
  			modelValue: 2,
  			pageSize: 5,
  			totalItems: 25,
  			maxVisiblePages: 3
  		})
  		const logic = useKPaginationLogic(props as any, emit)
  		expect(logic.totalPages.value).toBe(5)
  		expect(logic.currentPage.value).toBe(2)

  		logic.pageClicked(3)
  		expect(emit).toHaveBeenCalledWith('update:modelValue', 3)
  		expect(emit).toHaveBeenCalledWith('change', 3)

  		logic.goToPrev()
  		logic.goToNext()
  		logic.goToFirst()
  		logic.goToLast()
  		expect(logic.visiblePages.value.length).toBeGreaterThan(0)
  		expect(logic.getPageHref(2)).toBeUndefined()

  		props.modelValue = 4
  		await nextTick()
  		expect(logic.currentPage.value).toBe(4)

  		props.pageSize = 10
  		await nextTick()
  		expect(logic.totalPages.value).toBe(3)
  	})

  	it('handles pagination with dataProvider', async () => {
  		const dp = new CFlatClientDataProvider({ pageSize: 5 })
  		dp.setData(Array.from({ length: 20 }, (_, i) => ({ id: i + 1 })))
  		const emit = vi.fn()
  		const props = reactive({
  			dataProvider: dp,
  			currentPage: 1,
  			pageSize: 5
  		})
  		const logic = useKPaginationLogic(props as any, emit)
  		expect(logic.totalPages.value).toBe(4)

  		logic.pageClicked(2)
  		expect(dp.currentPage).toBe(2)

  		props.currentPage = 3
  		await nextTick()
  		expect(dp.currentPage).toBe(3)
  	})
  })

  describe('controlled urlPageParam synchronization', () => {
  	beforeEach(() => {
  		mockReplace.mockClear()
  		Object.keys(mockQuery).forEach(k => Reflect.deleteProperty(mockQuery, k))
  	})

  	it('emits update:currentPage, update:modelValue, and change on initial URL query hydration and route query changes in controlled mode', async () => {
  		mockQuery.page = '3'
  		const emitSpy = vi.fn()
  		const controlledPage = ref(1)

  		const Harness = defineComponent({
  			setup() {
  				const logic = useKPaginationLogic(
  					reactive({
  						get currentPage() { return controlledPage.value },
  						pageSize: 10,
  						totalItems: 50,
  						urlPageParam: 'page'
  					}) as any,
  					((event: string, val: number) => {
  						emitSpy(event, val)
  						if (event === 'update:currentPage') {
  							controlledPage.value = val
  						}
  					}) as any
  				)
  				return { logic }
  			},
  			render() {
  				return h('div')
  			}
  		})

  		const wrapper = mount(Harness)
  		await nextTick()

  		expect(controlledPage.value).toBe(3)
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:currentPage')).toEqual([['update:currentPage', 3]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:modelValue')).toEqual([['update:modelValue', 3]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'change')).toEqual([['change', 3]])
  		expect(mockReplace).not.toHaveBeenCalled()

  		emitSpy.mockClear()

  		// Browser forward navigation via route query change
  		mockQuery.page = '4'
  		await nextTick()
  		await nextTick()

  		expect(controlledPage.value).toBe(4)
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:currentPage')).toEqual([['update:currentPage', 4]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:modelValue')).toEqual([['update:modelValue', 4]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'change')).toEqual([['change', 4]])
  		expect(mockReplace).not.toHaveBeenCalled()

  		emitSpy.mockClear()

  		// Browser back navigation clearing query param back to page 1
  		Reflect.deleteProperty(mockQuery, 'page')
  		await nextTick()
  		await nextTick()

  		expect(controlledPage.value).toBe(1)
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:currentPage')).toEqual([['update:currentPage', 1]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'update:modelValue')).toEqual([['update:modelValue', 1]])
  		expect(emitSpy.mock.calls.filter(([e]) => e === 'change')).toEqual([['change', 1]])
  		expect(mockReplace).not.toHaveBeenCalled()

  		wrapper.unmount()
  	})

  	it('does not re-emit update:currentPage when updateUrlQuery updates the URL on user click or prop change in controlled mode', async () => {
  		const controlledPage = ref(1)
  		const updateEvents: number[] = []

  		const Harness = defineComponent({
  			components: { KPaginationGlobal },
  			setup() {
  				return {
  					controlledPage,
  					onUpdateCurrentPage: (val: number) => {
  						updateEvents.push(val)
  						controlledPage.value = val
  					}
  				}
  			},
  			template: `
  				<KPaginationGlobal
  					:currentPage="controlledPage"
  					:pageSize="10"
  					:totalItems="50"
  					urlPageParam="page"
  					@update:currentPage="onUpdateCurrentPage"
  				/>
  			`
  		})

  		const wrapper = mount(Harness)
  		await nextTick()

  		const page2Btn = wrapper.find('[aria-label="Page 2"]')
  		expect(page2Btn.exists()).toBe(true)
  		await page2Btn.trigger('click')
  		await nextTick()
  		await nextTick()

  		expect(controlledPage.value).toBe(2)
  		expect(updateEvents).toEqual([2])
  		expect(mockReplace).toHaveBeenCalledTimes(1)
  		expect(mockQuery.page).toBe('2')

  		// External controlled prop change syncs URL without emitting update:currentPage
  		updateEvents.length = 0
  		mockReplace.mockClear()
  		controlledPage.value = 5
  		await nextTick()
  		await nextTick()

  		expect(mockReplace).toHaveBeenCalledTimes(1)
  		expect(mockQuery.page).toBe('5')
  		expect(updateEvents).toEqual([])

  		wrapper.unmount()
  	})

  	it('preserves standalone dataProvider urlPageParam behavior without emitting update:currentPage on URL navigation', async () => {
  		mockQuery.page = '3'
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1 })))

  		const wrapper = mount(KPaginationGlobal, {
  			props: {
  				dataProvider: dp,
  				urlPageParam: 'page'
  			}
  		})
  		await nextTick()

  		expect(dp.currentPage).toBe(3)
  		expect(wrapper.emitted('update:currentPage')).toBeUndefined()
  		expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  		expect(wrapper.emitted('change')).toBeUndefined()

  		mockQuery.page = '2'
  		await nextTick()
  		await nextTick()

  		expect(dp.currentPage).toBe(2)
  		expect(wrapper.emitted('update:currentPage')).toBeUndefined()

  		wrapper.unmount()
  	})
  })
})
