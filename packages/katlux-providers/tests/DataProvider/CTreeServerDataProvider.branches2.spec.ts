import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from '../../services/DataProvider/CTreeServerDataProvider'

describe('CTreeServerDataProvider extra branch coverage', () => {
	it('handles getPage, nextPage, expand/collapse, and allData', async () => {
		const handler = vi.fn(async (page: number) => ({
			rows: page === 1
				? [
					{ id: 1, parentId: null, name: 'Root 1' },
					{ id: 2, parentId: 1, name: 'Child 1' },
				]
				: [
					{ id: 3, parentId: null, name: 'Root 2' }
				],
			rowCount: 3
		}))

		const dp = new CTreeServerDataProvider({
			pageSize: 2,
			idKey: 'id',
			parentKey: 'parentId'
		})
		await dp.setPageDataHandler(handler)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])
		expect(dp.rowCount).toBe(3)

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3])

		await dp.setCurrentPage(1)
		await dp.nextPage()
		expect(dp.currentPage).toBe(2)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3])

		await dp.setFilter({ name: 'Root 1' } as any, true)
		expect(dp.filter).toEqual({ name: 'Root 1' })
		await dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		expect(dp.sortList).toEqual([{ field: 'name', direction: 'desc' }])

		await dp.setPageSize(5)
		expect(dp.pageSize).toBe(5)

		handler.mockClear()
		await dp.refresh()
		expect(handler).toHaveBeenCalledWith(1, 5, { name: 'Root 1' }, [{ field: 'name', direction: 'desc' }], expect.anything(), expect.anything())
	})

	it('handles pageDataHandler returning null or throwing', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		try {
			const dpNull = new CTreeServerDataProvider({ pageSize: 5 })
			await dpNull.setPageDataHandler(async () => null as any)
			await dpNull.setCurrentPage(2)
			expect(dpNull.pageData).toEqual([])
			expect(dpNull.rowCount).toBe(0)

			const dpErr = new CTreeServerDataProvider({ pageSize: 5 })
			await dpErr.setPageDataHandler(async () => { throw new Error('server fail') })
			await expect(dpErr.setCurrentPage(2)).resolves.not.toThrow()
			expect(dpErr.error).toBeInstanceOf(Error)
			expect((dpErr.error as Error).message).toBe('server fail')
			expect(dpErr.pageData).toEqual([])
		} finally {
			errSpy.mockRestore()
		}
	})

	it('covers resolveRangeRows edge cases, fetchAll caching, and expand/collapse without handler', async () => {
		const dpNoHandler = new CTreeServerDataProvider({ pageSize: 2, expandedByDefault: true })
		expect(await dpNoHandler.resolveRangeRows(0, 2)).toEqual([])
		expect(await dpNoHandler.fetchAll()).toEqual([])
		expect(dpNoHandler.isExpanded(1)).toBe(true)
		dpNoHandler.toggleNode(1)
		expect(dpNoHandler.isExpanded(1)).toBe(false)
		expect(dpNoHandler.expandedNodes.has(1)).toBe(true)
		dpNoHandler.expand(2)
		expect(dpNoHandler.expandedNodes.has(2)).toBe(true)
		dpNoHandler.collapse(2)
		expect(dpNoHandler.expandedNodes.has(2)).toBe(false)
		dpNoHandler.collapseAll()
		expect(dpNoHandler.expandedNodes.size).toBe(0)

		const handler = vi.fn(async (page: number, pageSize: number) => ({
			rows: pageSize === 0
				? [
					{ id: 1, parentId: null, name: 'R1' },
					{ id: 2, parentId: null, name: 'R2' },
					{ id: 3, parentId: null, name: 'R3' },
					{ id: 4, parentId: null, name: 'R4' },
				]
				: [{ id: page, parentId: null, name: `R${page}` }],
			rowCount: 4,
		}))
		const dp = new CTreeServerDataProvider({ pageSize: 1 })
		await dp.setPageDataHandler(handler)

		expect(await dp.resolveRangeRows(2, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])
		expect(await dp.resolveRangeRows(10, 12)).toEqual([])
		const range = await dp.resolveRangeRows(0, 2)
		expect(range.map((r: any) => r.id)).toEqual([1, 2])

		const all1 = await dp.fetchAll()
		expect(all1.map((r: any) => r.id)).toEqual([1, 2, 3, 4])
		const callsAfterAll1 = handler.mock.calls.length
		const all2 = await dp.fetchAll()
		expect(all2).toEqual(all1)
		expect(handler.mock.calls.length).toBe(callsAfterAll1)

		const all3 = await dp.fetchAll({ disableCache: true })
		expect(all3).toEqual(all1)
		expect(handler.mock.calls.length).toBeGreaterThan(callsAfterAll1)

		const dpNullAll = new CTreeServerDataProvider({ pageSize: 1 })
		await dpNullAll.setPageDataHandler(async () => null as any)
		expect(await dpNullAll.fetchAll()).toEqual([])

		dp.setEncryption({ enabled: false, key: 'k1' } as any)
		expect(dp.encryption).toEqual({ enabled: false, key: 'k1' })
		dp.setEncryption({ enabled: false, key: 'k2' } as any)
		expect(dp.encryption).toEqual({ enabled: false, key: 'k2' })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()

		handler.mockClear()
		await dp.refresh(true)
		expect(handler).toHaveBeenCalledWith(1, 1, null, [], expect.anything(), expect.objectContaining({ disableCache: true }))

		handler.mockClear()
		await dp.refresh(false)
		expect(handler).toHaveBeenCalledTimes(1)
		expect((handler.mock.calls[0] as any[])?.[5]?.disableCache).toBeUndefined()
	})
})
