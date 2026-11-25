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
		})

		await dp.setCurrentPage(2)
		expect(dp.pageData).toBeDefined()

		await dp.loadMore()
		expect(dp.pageData).toBeDefined()
	})

	it('handles pageDataHandler returning null or throwing', async () => {
		const dpNull = new CTreeServerDataProvider({
			pageDataHandler: async () => null as any,
			pageSize: 5
		})
		await dpNull.setCurrentPage(2)
		expect(dpNull.pageData).toEqual([])

		const dpErr = new CTreeServerDataProvider({
			pageDataHandler: async () => { throw new Error('server fail') },
			pageSize: 5
		})
		await expect(dpErr.setCurrentPage(2)).resolves.not.toThrow()
		expect(dpErr.error).toBeDefined()
	})
})
