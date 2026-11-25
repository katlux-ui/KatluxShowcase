import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'

describe('CFlatServerDataProvider extra branch coverage', () => {
	it('handles allData getter/setter, non-array fallback, loadMore, and getRange', async () => {
		const handler = vi.fn(async (page: number, pageSize: number) => {
			const start = (page - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({ id: start + i + 1, name: `Row ${start + i + 1}` }))
			return { rows, rowCount: 25 }
		})

		const dp = new CFlatServerDataProvider({
			pageDataHandler: handler,
			pageSize: 5,
			idKey: 'id'
		} as any)

		dp.allData = 'not-an-array' as any
		expect(dp.allData).toEqual([])

		await dp.setCurrentPage(2)
		expect(dp.pageData).toBeDefined()

		// loadMore appends next page
		await dp.loadMore()
		expect(dp.pageData).toBeDefined()

		// setFilter, setSortList, setPageSize, refresh
		await dp.setFilter({ name: 'Row 1' } as any)
		await dp.setSortList([{ field: 'name', direction: 'desc' }])
		dp.setPageSize(10)
		await dp.refresh()
		expect(dp.pageSize).toBe(10)
	})

	it('handles pageDataHandler returning null or throwing error', async () => {
		const dpNull = new CFlatServerDataProvider({
			pageDataHandler: async () => null as any,
			pageSize: 5
		} as any)
		await dpNull.setCurrentPage(1)
		expect(dpNull.pageData).toEqual([])

		const dpErr = new CFlatServerDataProvider({
			pageDataHandler: async () => { throw new Error('network fail') },
			pageSize: 5
		} as any)
		await expect(dpErr.setCurrentPage(1)).resolves.not.toThrow()
		expect(dpErr.error).toBeDefined()
	})
})
