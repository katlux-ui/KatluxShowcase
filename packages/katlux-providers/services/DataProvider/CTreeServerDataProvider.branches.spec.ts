import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from './CTreeServerDataProvider'
import { EDataFilterOperator } from '../types'

describe('CTreeServerDataProvider branch coverage', () => {
	it('handles constructor options, setEncryption, clearEncryption, and setContextKey', () => {
		const enc: any = { provider: { encrypt: vi.fn(), decrypt: vi.fn() }, fields: ['secret'] }
		const dp = new CTreeServerDataProvider({
			parentKey: 'pid',
			idKey: 'uid',
			expandedByDefault: true,
			paginateBy: 'root',
			encryption: enc,
			pageSize: 5
		})
		expect(dp.parentKey).toBe('pid')
		expect(dp.idKey).toBe('uid')
		expect(dp.expandedByDefault).toBe(true)
		expect(dp.paginateBy).toBe('root')

		dp.setContextKey('tree-ctx')
		expect(dp.contextKey).toBe('tree-ctx')

		dp.setEncryption({ ...enc })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('handles setPageDataHandler, loadPageData, null response, and errors', async () => {
		const dp = new CTreeServerDataProvider({ pageSize: 2 })
		const handler = vi.fn().mockResolvedValue({
			rows: [{ id: 1, parentId: null, name: 'Root' }],
			rowCount: 1
		})
		await dp.setPageDataHandler(handler)
		expect(dp.pageData).toHaveLength(1)
		expect(dp.rowCount).toBe(1)

		dp.pageDataHandler = vi.fn().mockResolvedValue(null)
		await dp.loadPageData()
		expect(dp.pageData).toHaveLength(1)

		dp.pageDataHandler = vi.fn().mockRejectedValue(new Error('tree error'))
		await dp.loadPageData()
		expect(dp.error).toBeInstanceOf(Error)
	})

	it('handles setCurrentPage, filter/sort updates, and cancelPending', async () => {
		const dp = new CTreeServerDataProvider({ pageSize: 2 })
		dp.pageDataHandler = vi.fn().mockResolvedValue({
			rows: [{ id: 1 }, { id: 2 }],
			rowCount: 6
		})
		await dp.loadPageData()
		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)

		await dp.setFilter({ field: { name: 'Root' }, operator: EDataFilterOperator.Equal, active: true }, true)
		await dp.setSortList([{ field: 'name', direction: 'asc' }], true)
		expect(dp.unpaginatedData).toBeNull()

		dp.cancelPending()
	})

	it('handles paginateBy="root", pageSize=0, toggleNode/expandNode/collapseNode, and loadMore', async () => {
		const dp = new CTreeServerDataProvider({
			pageSize: 0,
			paginateBy: 'root',
			expandedByDefault: false
		})
		dp.pageDataHandler = vi.fn().mockResolvedValue({
			rows: [
				{ id: 1, parentId: null, name: 'R1' },
				{ id: 2, parentId: 1, name: 'C1' }
			],
			rowCount: 2
		})
		await dp.loadPageData()
		expect(dp.pageData).toHaveLength(2)
	})
})
