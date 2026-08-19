import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKPaginationLogic } from './KPagination.logic'

describe('useKPaginationLogic Unit Tests', () => {
	const createMockProvider = (rowCount = 50, pageSize = 10, currentPage = 1) => ({
		rowCount: ref(rowCount),
		pageSize: ref(pageSize),
		currentPage: ref(currentPage),
		urlPageParam: ref(''),
	} as any)

	it('calculates totalPages accurately', () => {
		const dp = createMockProvider(45, 10)
		const { totalPages } = useKPaginationLogic({ dataProvider: dp })

		expect(totalPages.value).toBe(5)
	})

	it('navigates next, prev, first, and last correctly', () => {
		const dp = createMockProvider(50, 10, 1)
		const { goToNext, goToPrev, goToFirst, goToLast } = useKPaginationLogic({ dataProvider: dp })

		goToNext()
		expect(dp.currentPage.value).toBe(2)

		goToPrev()
		expect(dp.currentPage.value).toBe(1)

		goToLast()
		expect(dp.currentPage.value).toBe(5)

		goToFirst()
		expect(dp.currentPage.value).toBe(1)
	})
})
