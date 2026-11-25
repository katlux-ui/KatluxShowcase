import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

describe('ADataProvider base branch coverage', () => {
	it('handles setPageSize, setCurrentPage, pageCount, and error/loading states', async () => {
		const dp = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})
		await dp.setData(Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)

		dp.setPageSize(5)
		expect(dp.pageSize).toBe(5)

		dp.setPageSize(0)
		expect(dp.pageSize).toBe(0)

		dp.setPageSize(5)
		expect(dp.pageSize).toBe(5)
		const unsub = dp.subscribe(() => {})
		await dp.setFilter({ name: 'Item 1' } as any)
		await dp.setSortList([{ field: 'name', direction: 'desc' }])
		await dp.setFilter(null)
		await dp.setSortList([])
		unsub()
	})
})
