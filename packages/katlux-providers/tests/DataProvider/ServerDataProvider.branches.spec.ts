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
		dp.setEncryption({ enabled: true, key: 'k2', fields: ['name'] })
		dp.clearEncryption()
		dp.clearEncryption()

		await dp.loadPageData()
		expect(dp.pageData).toEqual([])
		expect(dp.rowCount).toBe(0)
	})

	it('CFlatServerDataProvider handles setPageDataHandler, setCurrentPage, and handler errors', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		await dp.setPageDataHandler(async (page, size) => ({
			rows: [{ id: page * 10 + 1 }, { id: page * 10 + 2 }],
			rowCount: 4
		}))
		expect(dp.pageData).toHaveLength(2)
		expect(dp.rowCount).toBe(4)

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)

		const errHandler = vi.fn().mockRejectedValue(new Error('server fail'))
		await dp.setPageDataHandler(errHandler)
		expect(dp.error).toBeInstanceOf(Error)
	})

	it('CFlatServerDataProvider handles resolveRangeRows, fetchAll, loadMore, refresh, and cancelPending', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		await dp.setPageDataHandler(async (page) => ({
			rows: [{ id: page * 2 - 1 }, { id: page * 2 }],
			rowCount: 4
		}))

		expect(await dp.resolveRangeRows(2, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])
		expect(await dp.resolveRangeRows(10, 12)).toEqual([])
		expect(Array.isArray(await dp.resolveRangeRows(0, 2))).toBe(true)

		await dp.loadMore()
		expect(dp.pageData.length).toBeGreaterThanOrEqual(2)

		const all = await dp.fetchAll()
		expect(Array.isArray(all)).toBe(true)
		await dp.refresh(true)
		await dp.refresh(false)
		dp.cancelPending()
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

		dp.setContextKey('tree-ctx')
		expect(dp.contextKey).toBe('tree-ctx')

		dp.setEncryption({ enabled: true, key: 'k2', fields: ['name'] })
		dp.clearEncryption()
		dp.clearEncryption()

		// null pageDataHandler
		await dp.loadPageData()
		expect(dp.pageData).toEqual([])

		await dp.setPageDataHandler(async () => ({
			rows: [{ uid: 1, pid: null, name: 'Root' }],
			rowCount: 1
		}))
		expect(dp.pageData).toHaveLength(1)
		expect(dp.rowCount).toBe(1)

		await dp.setCurrentPage(1)
		expect(dp.currentPage).toBe(1)
	})
})
