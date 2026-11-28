import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator } from '../../services/types'

describe('CFlatClientDataProvider & CTreeClientDataProvider branch coverage', () => {
	it('CFlatClientDataProvider handles filter, sort, pagination, and CRUD', async () => {
		const dp = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 2
		})
		await dp.setData([
			{ id: 1, name: 'Charlie', age: 30 },
			{ id: 2, name: 'Alice', age: 25 },
			{ id: 3, name: 'Bob', age: 35 }
		])

		await dp.setSortList([{ field: 'name', direction: 'asc' }], true)
		expect(dp.pageData.map((r: any) => r.name)).toEqual(['Alice', 'Bob'])
		expect(dp.rowCount).toBe(3)

		await dp.setFilter({ operator: EDataFilterOperator.GreaterThan, field: { age: 26 }, active: true }, true)
		expect(dp.pageData.map((r: any) => r.name)).toEqual(['Bob', 'Charlie'])
		expect(dp.rowCount).toBe(2)

		await dp.setFilter(null, true)
		expect(dp.pageData.map((r: any) => r.name)).toEqual(['Alice', 'Bob'])
		expect(dp.rowCount).toBe(3)

		await dp.setPageSize(1)
		await dp.setCurrentPage(2)
		expect(dp.pageData).toEqual([{ id: 3, name: 'Bob', age: 35 }])
	})

	it('CTreeClientDataProvider handles filter, sort, pagination, and expand/collapse', async () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 2
		})
		await dp.setData([
			{ id: 1, parentId: null, name: 'Root A' },
			{ id: 2, parentId: 1, name: 'Child A1' },
			{ id: 3, parentId: null, name: 'Root B' }
		])

		await dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		await dp.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'Child' }, active: true }, true)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])

		await dp.setFilter(null, true)
		await dp.setPageSize(10)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3, 1])

		dp.expand(1)
		expect(dp.expandedNodes.has(1)).toBe(true)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3, 1, 2])

		dp.collapse(1)
		expect(dp.expandedNodes.has(1)).toBe(false)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3, 1])
	})
})
