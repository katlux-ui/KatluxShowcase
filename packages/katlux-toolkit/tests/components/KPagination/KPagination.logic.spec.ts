import { describe, it, expect, vi } from 'vitest'
import { useKPaginationLogic } from '#toolkit/components/KPagination/KPagination.logic'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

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
})
