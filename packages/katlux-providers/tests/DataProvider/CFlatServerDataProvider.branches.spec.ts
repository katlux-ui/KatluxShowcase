import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'

describe('CFlatServerDataProvider — branch coverage', () => {
	it('constructs with options and supports setEncryption/clearEncryption/setContextKey', () => {
		const dp = new CFlatServerDataProvider({
			idKey: 'uid',
			encryption: { enabled: true, fields: ['name'], key: 'k1' } as any,
		})
		expect(dp.idKey).toBe('uid')
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k1' })
		dp.setContextKey('ctx-flat')
		expect(dp.contextKey).toBe('ctx-flat')
		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k2' })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('setPageDataHandler loads data and handles array vs IDataResult', async () => {
		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(vi.fn().mockResolvedValue({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			totalCount: 2,
		}))
		expect(dp.pageData).toEqual([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])

		await dp.setPageDataHandler(vi.fn().mockResolvedValue([{ id: 3, name: 'C' }] as any))
		expect(dp.pageData).toEqual([{ id: 3, name: 'C' }])
	})

	it('handles pageDataHandler errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(vi.fn().mockRejectedValue(new Error('server error')))
		expect(dp.pageData).toEqual([])
		expect(dp.error).toBeInstanceOf(Error)
		expect((dp.error as Error).message).toBe('server error')
		errSpy.mockRestore()
	})

	it('hasMore, loadMore, fetchAll, refresh, and cancelPending cover pagination and unpaginated branches', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		expect(dp.hasMore).toBe(false)
		expect(await dp.fetchAll()).toEqual([])

		const handler = vi.fn().mockImplementation(async (page: number, pageSize: number) => {
			if (pageSize === 0) {
				return { data: [{ id: 1 }, { id: 2 }, { id: 3 }], rowCount: 3 }
			}
			if (page === 1) {
				return { data: [{ id: 1 }, { id: 2 }], rowCount: 3 }
			}
			return { data: [{ id: 3 }], rowCount: 3 }
		})

		await dp.setPageDataHandler(handler)
		expect(dp.hasMore).toBe(true)

		await dp.loadMore()
		expect(dp.pageData).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }])
		expect(dp.hasMore).toBe(false)

		// loadMore when hasMore is false is a no-op
		const callsBefore = handler.mock.calls.length
		await dp.loadMore()
		expect(handler.mock.calls.length).toBe(callsBefore)

		const all = await dp.fetchAll()
		expect(all).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }])

		await dp.refresh(true)
		expect(dp.currentPage).toBe(1)
		expect(dp.pageData).toEqual([{ id: 1 }, { id: 2 }])

		dp.setSortList([{ field: 'id', direction: 'desc' }])
		expect(dp.hasPendingDebounce).toBe(true)
		dp.cancelPending()
		expect(dp.hasPendingDebounce).toBe(false)
	})

	it('resolveRangeRows handles invalid bounds, pageSize<=0, and range caching', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		expect(await dp.resolveRangeRows(2, 2)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])

		const handler = vi.fn().mockImplementation(async (page: number) => {
			if (page === 1) return { data: [{ id: 1 }, { id: 2 }], rowCount: 4 }
			return { data: [{ id: 3 }, { id: 4 }], rowCount: 4 }
		})
		await dp.setPageDataHandler(handler)

		expect(await dp.resolveRangeRows(5, 6)).toEqual([])

		const range = await dp.resolveRangeRows(1, 4)
		expect(range.map((r: any) => r.id)).toEqual([2, 3, 4])

		// Second call hits _rangeCache
		const callsAfterFirst = handler.mock.calls.length
		const cachedRange = await dp.resolveRangeRows(1, 4)
		expect(cachedRange.map((r: any) => r.id)).toEqual([2, 3, 4])
		expect(handler.mock.calls.length).toBe(callsAfterFirst)

		// pageSize <= 0 delegates to super.resolveRangeRows
		dp.pageSize = 0
		expect(await dp.resolveRangeRows(0, 1)).toEqual([{ id: 1 }])
	})

	it('covers setFilter, sortList, pageSize, currentPage, and refresh(false)', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		const handler = vi.fn().mockResolvedValue({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			rowCount: 2,
		})
		await dp.setPageDataHandler(handler)
		const filter = { active: true, operator: '==' as any, field: { name: 'A' } }
		await dp.setFilter(filter, true)
		expect(dp.filter).toEqual(filter)

		await dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		expect(dp.sortList).toEqual([{ field: 'name', direction: 'desc' }])

		dp.pageSize = 5
		expect(dp.pageSize).toBe(5)

		handler.mockClear()
		await dp.setCurrentPage(1)
		expect(dp.currentPage).toBe(1)
		expect(handler).toHaveBeenCalledWith(1, 5, filter, [{ field: 'name', direction: 'desc' }], expect.anything())

		handler.mockClear()
		await dp.refresh(false)
		expect(handler).toHaveBeenCalledWith(1, 5, filter, [{ field: 'name', direction: 'desc' }], expect.objectContaining({ page: 1 }))
		expect(handler.mock.calls[0]?.[4]?.disableCache).toBeUndefined()
		expect(dp.pageData).toEqual([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])
	})
})
