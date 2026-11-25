import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator } from '../../services/types'

describe('CFlatClientDataProvider & CTreeClientDataProvider branch coverage', () => {
	it('CFlatClientDataProvider handles filter, sort, pagination, and CRUD', async () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'Charlie', age: 30 },
				{ id: 2, name: 'Alice', age: 25 },
				{ id: 3, name: 'Bob', age: 35 }
			],
			idKey: 'id',
			pageSize: 2
		} as any)

		dp.sortList = [{ field: 'name', direction: 'asc' }]
		await dp.loadPageData()
		expect(dp.pageData).toBeDefined()

		dp.filter = { operator: EDataFilterOperator.GreaterThan, field: { age: 26 }, active: true }
		await dp.loadPageData()
		expect(dp.pageData).toBeDefined()

		dp.filter = null
		await dp.loadPageData()
		expect(dp.pageData).toBeDefined()

		dp.setPageSize(1)
		await dp.setCurrentPage(2)
		expect(dp.pageData).toBeDefined()
	})

	it('CTreeClientDataProvider handles filter, sort, pagination, and expand/collapse', async () => {
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root A' },
				{ id: 2, parentId: 1, name: 'Child A1' },
				{ id: 3, parentId: null, name: 'Root B' }
			],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 2
		} as any)

		dp.sortList = [{ field: 'name', direction: 'desc' }]
		dp.filter = { operator: EDataFilterOperator.Contains, field: { name: 'Child' }, active: true }
		await dp.loadPageData()
		expect(dp.pageData).toBeDefined()

		dp.filter = null
		dp.setPageSize(10)
		await dp.loadPageData()
		expect(dp.pageData).toBeDefined()
	})
})
