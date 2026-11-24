import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKPaginationLogic } from './KPagination.logic'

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
