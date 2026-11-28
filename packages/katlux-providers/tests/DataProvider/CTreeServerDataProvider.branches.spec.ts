import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'

describe('CTreeServerDataProvider — branch coverage', () => {
	it('constructs with options and supports setEncryption/clearEncryption/setContextKey', () => {
		const dp = new CTreeServerDataProvider({
			parentKey: 'pid',
			idKey: 'uid',
			expandedByDefault: true,
			paginateBy: 'root' as any,
			encryption: { enabled: true, fields: ['name'], key: 'k1' } as any,
		})
		expect(dp.parentKey).toBe('pid')
		expect(dp.idKey).toBe('uid')
		expect(dp.expandedByDefault).toBe(true)
		expect(dp.paginateBy).toBe('root')
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k1' })

		dp.setContextKey('ctx-1')
		expect(dp.contextKey).toBe('ctx-1')

		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k2' })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('setPageDataHandler loads data and setCurrentPage preserves verified stream', async () => {
		const dp = new CTreeServerDataProvider()
		const handler = vi.fn().mockResolvedValue({
			data: [{ id: 1, parentId: null, name: 'Root' }],
			totalCount: 1,
		})
		await dp.setPageDataHandler(handler)
		expect(handler).toHaveBeenCalledTimes(1)
		expect(dp.pageData).toEqual([{ id: 1, parentId: null, name: 'Root' }])

		await dp.setCurrentPage(1)
		expect(dp.currentPage).toBe(1)
		expect(dp.pageData).toEqual([{ id: 1, parentId: null, name: 'Root' }])
	})

	it('handles pageDataHandler errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		const dp = new CTreeServerDataProvider()
		await dp.setPageDataHandler(vi.fn().mockRejectedValue(new Error('network fail')))
		expect(dp.pageData).toEqual([])
		expect(dp.error).toBeInstanceOf(Error)
		expect((dp.error as Error).message).toBe('network fail')
		errSpy.mockRestore()
	})

	it('hasMore, loadMore, fetchAll, resolveRangeRows, and cancelPending cover pagination and caching', async () => {
		const dp = new CTreeServerDataProvider({ pageSize: 2 })
		expect(dp.hasMore).toBe(false)
		expect(await dp.fetchAll()).toEqual([])
		expect(await dp.resolveRangeRows(2, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])

		const handler = vi.fn().mockImplementation(async (page: number, pageSize: number) => {
			if (pageSize === 0) {
				return {
					data: [
						{ id: 1, parentId: null, name: 'R1' },
						{ id: 2, parentId: null, name: 'R2' },
						{ id: 3, parentId: null, name: 'R3' },
					],
					rowCount: 3,
				}
			}
			if (page === 1) {
				return {
					data: [
						{ id: 1, parentId: null, name: 'R1' },
						{ id: 2, parentId: null, name: 'R2' },
					],
					rowCount: 3,
				}
			}
			return {
				data: [{ id: 3, parentId: null, name: 'R3' }],
				rowCount: 3,
			}
		})

		await dp.setPageDataHandler(handler)
		expect(dp.hasMore).toBe(true)

		await dp.loadMore()
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2, 3])
		expect(dp.hasMore).toBe(false)

		const all1 = await dp.fetchAll()
		expect(all1.map((r: any) => r.id)).toEqual([1, 2, 3])
		const callsAfterFetchAll = handler.mock.calls.length
		const all2 = await dp.fetchAll()
		expect(all2.map((r: any) => r.id)).toEqual([1, 2, 3])
		expect(handler.mock.calls.length).toBe(callsAfterFetchAll)
		const all3 = await dp.fetchAll({ disableCache: true })
		expect(all3.map((r: any) => r.id)).toEqual([1, 2, 3])
		expect(handler.mock.calls.length).toBeGreaterThan(callsAfterFetchAll)

		const range = await dp.resolveRangeRows(0, 3)
		expect(range.map((r: any) => r.id)).toEqual([1, 2, 3])
		expect(await dp.resolveRangeRows(5, 6)).toEqual([])

		dp.setSortList([{ field: 'name', direction: 'desc' }])
		expect(dp.hasPendingDebounce).toBe(true)
		dp.cancelPending()
		expect(dp.hasPendingDebounce).toBe(false)
	})

	it('toggleNode, expand, collapse, collapseAll, and isExpanded work before and after load', async () => {
		const dp = new CTreeServerDataProvider({ expandedByDefault: false })
		expect(dp.isExpanded(1)).toBe(false)
		dp.toggleNode(1)
		expect(dp.isExpanded(1)).toBe(true)
		dp.toggleNode(1)
		expect(dp.isExpanded(1)).toBe(false)
		dp.expand(2)
		expect(dp.isExpanded(2)).toBe(true)
		dp.collapse(2)
		expect(dp.isExpanded(2)).toBe(false)
		dp.expand(3)
		dp.collapseAll()
		expect(dp.isExpanded(3)).toBe(false)

		const dpDefaultExpanded = new CTreeServerDataProvider({ expandedByDefault: true })
		expect(dpDefaultExpanded.isExpanded(1)).toBe(true)
		dpDefaultExpanded.toggleNode(1)
		expect(dpDefaultExpanded.isExpanded(1)).toBe(false)

		const handler = vi.fn().mockResolvedValue({ data: [{ id: 1, parentId: null }], rowCount: 1 })
		await dp.setPageDataHandler(handler)
		const callsBefore = handler.mock.calls.length
		dp.toggleNode(1)
		expect(dp.isExpanded(1)).toBe(true)
		dp.expand(2)
		expect(dp.isExpanded(2)).toBe(true)
		dp.collapse(2)
		expect(dp.isExpanded(2)).toBe(false)
		dp.collapseAll()
		expect(dp.isExpanded(1)).toBe(false)
		expect(handler.mock.calls.length).toBeGreaterThan(callsBefore)
	})

	it('covers setFilter, sortList, pageSize, refresh(true/false), and paginateBy=root', async () => {
		const dp = new CTreeServerDataProvider({ pageSize: 2, paginateBy: 'root' as any })
		const handler = vi.fn().mockResolvedValue({
			data: [{ id: 1, parentId: null, name: 'R1' }, { id: 2, parentId: 1, name: 'C1' }],
			rowCount: 2,
		})
		await dp.setPageDataHandler(handler)
		const filter = { active: true, operator: '==' as any, field: { name: 'R1' } }
		await dp.setFilter(filter, true)
		expect(dp.filter).toEqual(filter)

		await dp.setSortList([{ field: 'name', direction: 'asc' }], true)
		expect(dp.sortList).toEqual([{ field: 'name', direction: 'asc' }])

		dp.pageSize = 10
		expect(dp.pageSize).toBe(10)

		handler.mockClear()
		await dp.refresh(true)
		expect(handler).toHaveBeenCalledWith(
			1,
			10,
			filter,
			[{ field: 'name', direction: 'asc' }],
			expect.objectContaining({ paginateBy: 'root' }),
			expect.objectContaining({ disableCache: true }),
		)

		handler.mockClear()
		await dp.refresh(false)
		expect(handler).toHaveBeenCalledWith(
			1,
			10,
			filter,
			[{ field: 'name', direction: 'asc' }],
			expect.objectContaining({ paginateBy: 'root' }),
			expect.anything(),
		)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])

		handler.mockClear()
		await dp.setPageSize(0)
		expect(dp.pageSize).toBe(0)
		await dp.setCurrentPage(1)
		expect(handler).toHaveBeenLastCalledWith(
			1,
			0,
			filter,
			[{ field: 'name', direction: 'asc' }],
			expect.objectContaining({ paginateBy: 'root' }),
			expect.anything(),
		)
	})
})
