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

	it('bounds _rangeCache with LRU eviction at 50 pages and clears on refresh or query-signature change', async () => {
		const pageSize = 2
		const totalRows = 150
		const handler = vi.fn(async (page: number, size: number) => {
			const start = (page - 1) * size
			const rows = Array.from({ length: size }, (_, i) => ({
				id: start + i + 1,
				parentId: null,
				name: `Node ${start + i + 1}`
			}))
			return { rows, rowCount: totalRows }
		})

		const dp = new CTreeServerDataProvider({ pageSize })
		await dp.setPageDataHandler(handler)
		handler.mockClear()

		// Populate _rangeCache with pages 1..50 (filling the 50-page LRU cap)
		for (let page = 1; page <= 50; page++) {
			const start = (page - 1) * pageSize
			const rows = await dp.resolveRangeRows(start, start + pageSize)
			expect(rows.map((r: any) => r.id)).toEqual([start + 1, start + 2])
		}
		expect((dp as any)._rangeCache.size).toBe(50)

		// Touch page 1 so it becomes most-recently-used and page 2 becomes least-recently-used
		handler.mockClear()
		const cachedPage1 = await dp.resolveRangeRows(0, pageSize)
		expect(cachedPage1.map((r: any) => r.id)).toEqual([1, 2])
		expect(handler).not.toHaveBeenCalled()

		// Fetching page 51 should evict page 2 while keeping page 1 and maintaining the 50-page cap
		const page51Rows = await dp.resolveRangeRows(50 * pageSize, 51 * pageSize)
		expect(page51Rows.map((r: any) => r.id)).toEqual([101, 102])
		expect(handler).toHaveBeenCalledTimes(1)
		expect(handler).toHaveBeenLastCalledWith(51, pageSize, null, [], expect.anything(), { sideChannel: true })
		expect((dp as any)._rangeCache.size).toBe(50)

		// Page 1 must still be a cache hit
		handler.mockClear()
		await dp.resolveRangeRows(0, pageSize)
		expect(handler).not.toHaveBeenCalled()

		// Page 2 must have been evicted and require a new fetch
		const refetchedPage2 = await dp.resolveRangeRows(pageSize, pageSize * 2)
		expect(refetchedPage2.map((r: any) => r.id)).toEqual([3, 4])
		expect(handler).toHaveBeenCalledTimes(1)
		expect(handler).toHaveBeenLastCalledWith(2, pageSize, null, [], expect.anything(), { sideChannel: true })

		// Query-signature change invalidates previous _rangeCache entries on next range resolution
		await dp.setFilter({ name: 'Node' } as any, true)
		handler.mockClear()
		await dp.resolveRangeRows(pageSize * 2, pageSize * 3)
		expect(handler).toHaveBeenCalledTimes(1)
		expect(handler).toHaveBeenLastCalledWith(3, pageSize, { name: 'Node' }, [], expect.anything(), { sideChannel: true })
		expect((dp as any)._rangeCache.size).toBe(1)

		// refresh() explicitly clears _rangeCache via _invalidateRangeCache()
		await dp.refresh()
		expect((dp as any)._rangeCache.size).toBe(0)
	})
})
