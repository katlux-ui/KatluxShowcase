import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'

describe('CFlatServerDataProvider extra branch coverage', () => {
	it('handles allData getter/setter, non-array fallback, pagination, and refresh', async () => {
		const handler = vi.fn(async (page: number, pageSize: number) => {
			const start = (page - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({ id: start + i + 1, name: `Row ${start + i + 1}` }))
			return { rows, rowCount: 25 }
		})

		const dp = new CFlatServerDataProvider({
			pageSize: 5,
			idKey: 'id'
		})
		await dp.setPageDataHandler(handler)

		dp.allData = 'not-an-array' as any
		expect(dp.allData).toEqual([])

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)
		expect(dp.rowCount).toBe(25)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([6, 7, 8, 9, 10])

		// nextPage advances to page 3
		await dp.nextPage()
		expect(dp.currentPage).toBe(3)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([11, 12, 13, 14, 15])

		// setFilter, setSortList, setPageSize, refresh
		await dp.setFilter({ name: 'Row 1' } as any, true)
		expect(dp.filter).toEqual({ name: 'Row 1' })

		await dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		expect(dp.sortList).toEqual([{ field: 'name', direction: 'desc' }])

		await dp.setPageSize(10)
		expect(dp.pageSize).toBe(10)
		expect(dp.pageData).toHaveLength(10)

		handler.mockClear()
		await dp.refresh()
		expect(handler).toHaveBeenCalledWith(1, 10, { name: 'Row 1' }, [{ field: 'name', direction: 'desc' }], expect.anything())
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
	})

	it('handles pageDataHandler returning null or throwing error', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		try {
			const dpNull = new CFlatServerDataProvider({
				pageSize: 5
			})
			await dpNull.setPageDataHandler(async () => null as any)
			await dpNull.setCurrentPage(1)
			expect(dpNull.pageData).toEqual([])
			expect(dpNull.rowCount).toBe(0)

			const dpErr = new CFlatServerDataProvider({
				pageSize: 5
			})
			await dpErr.setPageDataHandler(async () => { throw new Error('network fail') })
			await expect(dpErr.setCurrentPage(1)).resolves.not.toThrow()
			expect(dpErr.error).toBeInstanceOf(Error)
			expect((dpErr.error as Error).message).toBe('network fail')
			expect(dpErr.pageData).toEqual([])
		} finally {
			errSpy.mockRestore()
		}
	})
})
