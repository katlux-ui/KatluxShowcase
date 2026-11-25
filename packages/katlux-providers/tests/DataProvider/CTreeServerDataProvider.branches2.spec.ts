import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from '../../services/DataProvider/CTreeServerDataProvider'

describe('CTreeServerDataProvider extra branch coverage', () => {
	it('handles getPage, loadMore, expand/collapse, and allData', async () => {
		const handler = vi.fn(async () => ({
			rows: [
				{ id: 1, parentId: null, name: 'Root 1' },
				{ id: 2, parentId: 1, name: 'Child 1' },
				{ id: 3, parentId: null, name: 'Root 2' }
			],
			rowCount: 3
		}))

		const dp = new CTreeServerDataProvider({
			pageDataHandler: handler,
			pageSize: 10,
			idKey: 'id',
			parentKey: 'parentId'
		} as any)

		await dp.setCurrentPage(2)
		expect(dp.pageData).toBeDefined()

		await dp.loadMore()
		expect(dp.pageData).toBeDefined()

		await dp.setFilter({ name: 'Root 1' } as any)
		await dp.setSortList([{ field: 'name', direction: 'desc' }])
		dp.setPageSize(5)
		await dp.refresh()
		expect(dp.pageSize).toBe(5)
	})

	it('handles pageDataHandler returning null or throwing', async () => {
		const dpNull = new CTreeServerDataProvider({
			pageDataHandler: async () => null as any,
			pageSize: 5
		} as any)
		await dpNull.setCurrentPage(2)
		expect(dpNull.pageData).toEqual([])

		const dpErr = new CTreeServerDataProvider({
			pageDataHandler: async () => { throw new Error('server fail') },
			pageSize: 5
		} as any)
		await expect(dpErr.setCurrentPage(2)).resolves.not.toThrow()
		expect(dpErr.error).toBeDefined()
	})

	it('covers resolveRangeRows edge cases, fetchAll caching, and expand/collapse without handler', async () => {
		const dpNoHandler = new CTreeServerDataProvider({ pageSize: 2, expandedByDefault: true })
		expect(await dpNoHandler.resolveRangeRows(0, 2)).toEqual([])
		expect(await dpNoHandler.fetchAll()).toEqual([])
		expect(dpNoHandler.isExpanded(1)).toBe(true)
		dpNoHandler.toggleNode(1)
		expect(dpNoHandler.isExpanded(1)).toBe(false)
		dpNoHandler.expand(2)
		dpNoHandler.collapse(2)
		dpNoHandler.collapseAll()

		const handler = vi.fn(async (page: number) => ({
			rows: [{ id: page, parentId: null, name: `R${page}` }],
			rowCount: 4,
		}))
		const dp = new CTreeServerDataProvider({ pageDataHandler: handler, pageSize: 1 } as any)
		await dp.loadPageData()

		expect(await dp.resolveRangeRows(2, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])
		expect(await dp.resolveRangeRows(10, 12)).toEqual([])
		const range = await dp.resolveRangeRows(0, 2)
		expect(Array.isArray(range)).toBe(true)

		const all1 = await dp.fetchAll()
		const all2 = await dp.fetchAll()
		expect(all1).toEqual(all2)
		await dp.fetchAll({ disableCache: true })

		const dpNullAll = new CTreeServerDataProvider({ pageDataHandler: async () => null as any, pageSize: 1 } as any)
		expect(await dpNullAll.fetchAll()).toEqual([])

		dp.setEncryption({ enabled: false, key: 'k1' } as any)
		dp.setEncryption({ enabled: false, key: 'k2' } as any)
		dp.clearEncryption()
		dp.clearEncryption()
		await dp.refresh(true)
		await dp.refresh(false)
	})
})
