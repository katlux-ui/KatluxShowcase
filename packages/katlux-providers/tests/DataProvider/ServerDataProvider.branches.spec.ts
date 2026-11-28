import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'

describe('CFlatServerDataProvider & CTreeServerDataProvider branch coverage', () => {
	it('CFlatServerDataProvider handles allData, setEncryption, clearEncryption, setContextKey, and default pageDataHandler', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		dp.allData = null as any
		expect(dp.allData).toEqual([])
		dp.allData = [{ id: 1 }, { id: 2 }]
		expect(dp.allData).toHaveLength(2)

		dp.setContextKey('flat-ctx')
		expect(dp.contextKey).toBe('flat-ctx')

		dp.setEncryption({ enabled: true, key: 'k1', fields: ['name'] })
		expect(dp.encryption).toEqual({ enabled: true, key: 'k1', fields: ['name'] })
		dp.setEncryption({ enabled: true, key: 'k2', fields: ['name'] })
		expect(dp.encryption).toEqual({ enabled: true, key: 'k2', fields: ['name'] })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()

		await dp.loadPageData()
		expect(dp.pageData).toEqual([])
		expect(dp.rowCount).toBe(0)
	})

	it('CFlatServerDataProvider handles setPageDataHandler, setCurrentPage, and handler errors', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		await dp.setPageDataHandler(async (page, _size) => ({
			rows: [{ id: page * 10 + 1 }, { id: page * 10 + 2 }],
			rowCount: 4
		}))
		expect(dp.pageData).toEqual([{ id: 11 }, { id: 12 }])
		expect(dp.rowCount).toBe(4)

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)
		expect(dp.pageData).toEqual([{ id: 21 }, { id: 22 }])

		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		try {
			const errHandler = vi.fn().mockRejectedValue(new Error('server fail'))
			await dp.setPageDataHandler(errHandler)
			expect(dp.error).toBeInstanceOf(Error)
			expect((dp.error as Error).message).toBe('server fail')
		} finally {
			errSpy.mockRestore()
		}
	})

	it('CFlatServerDataProvider handles resolveRangeRows, fetchAll, loadMore, refresh, and cancelPending', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		const handler = vi.fn(async (page: number, pageSize: number) => ({
			rows: pageSize === 0
				? [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
				: [{ id: page * 2 - 1 }, { id: page * 2 }],
			rowCount: 4
		}))
		await dp.setPageDataHandler(handler)

		expect(await dp.resolveRangeRows(2, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])
		expect(await dp.resolveRangeRows(10, 12)).toEqual([])
		expect(await dp.resolveRangeRows(0, 2)).toEqual([{ id: 1 }, { id: 2 }])

		await dp.loadMore()
		expect(dp.pageData).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])

		const all = await dp.fetchAll()
		expect(all).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])

		handler.mockClear()
		await dp.refresh(true)
		expect(handler).toHaveBeenCalledWith(1, 2, null, [], expect.objectContaining({ disableCache: true }))
		expect(dp.pageData).toEqual([{ id: 1 }, { id: 2 }])

		handler.mockClear()
		await dp.refresh(false)
		expect(handler).toHaveBeenCalledTimes(1)
		expect((handler.mock.calls[0] as any[])?.[4]?.disableCache).toBeUndefined()

		dp.setSortList([{ field: 'id', direction: 'desc' }])
		expect(dp.hasPendingDebounce).toBe(true)
		dp.cancelPending()
		expect(dp.hasPendingDebounce).toBe(false)
	})

	it('CTreeServerDataProvider handles constructor options, encryption lifecycle, and null/valid pageDataHandler', async () => {
		const dp = new CTreeServerDataProvider({
			parentKey: 'pid',
			idKey: 'uid',
			expandedByDefault: true,
			paginateBy: 'root',
			encryption: { enabled: true, key: 'k1', fields: ['name'] }
		})
		expect(dp.parentKey).toBe('pid')
		expect(dp.idKey).toBe('uid')
		expect(dp.expandedByDefault).toBe(true)
		expect(dp.paginateBy).toBe('root')
		expect(dp.encryption).toEqual({ enabled: true, key: 'k1', fields: ['name'] })

		dp.setContextKey('tree-ctx')
		expect(dp.contextKey).toBe('tree-ctx')

		dp.setEncryption({ enabled: true, key: 'k2', fields: ['name'] })
		expect(dp.encryption).toEqual({ enabled: true, key: 'k2', fields: ['name'] })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()

		// null pageDataHandler
		await dp.loadPageData()
		expect(dp.pageData).toEqual([])

		await dp.setPageDataHandler(async () => ({
			rows: [{ uid: 1, pid: null, name: 'Root' }],
			rowCount: 1
		}))
		expect(dp.pageData).toEqual([{ uid: 1, pid: null, name: 'Root' }])
		expect(dp.rowCount).toBe(1)

		await dp.setCurrentPage(1)
		expect(dp.currentPage).toBe(1)
		expect(dp.pageData).toEqual([{ uid: 1, pid: null, name: 'Root' }])
	})
})
