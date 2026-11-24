import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'

describe('CFlatServerDataProvider — branch coverage', () => {
	it('constructs with options and supports setEncryption/clearEncryption/setContextKey', () => {
		const dp = new CFlatServerDataProvider({
			idKey: 'uid',
			encryption: { enabled: true, fields: ['name'], key: 'k1' } as any,
		})
		expect(dp.idKey).toBe('uid')
		dp.setContextKey('ctx-flat')
		expect(dp.contextKey).toBe('ctx-flat')
		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('setPageDataHandler loads data and handles array vs IDataResult', async () => {
		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(vi.fn().mockResolvedValue({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			totalCount: 2,
		}))
		expect(dp.pageData).toHaveLength(2)

		await dp.setPageDataHandler(vi.fn().mockResolvedValue([{ id: 3, name: 'C' }] as any))
		expect(dp.pageData).toHaveLength(1)
	})

	it('handles pageDataHandler errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(vi.fn().mockRejectedValue(new Error('server error')))
		expect(dp.pageData).toEqual([])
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
		expect(dp.pageData).toHaveLength(3)
		expect(dp.hasMore).toBe(false)

		// loadMore when hasMore is false is a no-op
		const callsBefore = handler.mock.calls.length
		await dp.loadMore()
		expect(handler.mock.calls.length).toBe(callsBefore)

		const all = await dp.fetchAll()
		expect(all).toHaveLength(3)

		await dp.refresh(true)
		expect(dp.currentPage).toBe(1)

		dp.cancelPending()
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
		expect(await dp.resolveRangeRows(0, 1)).toBeDefined()
	})

	it('covers setFilter, sortList, pageSize, currentPage, and refresh(false)', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		const handler = vi.fn().mockResolvedValue({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			rowCount: 2,
		})
		await dp.setPageDataHandler(handler)
		dp.setFilter({ active: true, operator: 'eq' as any, field: { name: 'A' } })
		dp.sortList = [{ field: 'name', direction: 'desc' }]
		dp.pageSize = 5
		await dp.setCurrentPage(1)
		await dp.refresh(false)
		expect(dp.pageData).toHaveLength(2)
	})
})
