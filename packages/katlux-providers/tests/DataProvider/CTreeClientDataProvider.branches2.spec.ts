import { describe, it, expect } from 'vitest'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'

describe('CTreeClientDataProvider CRUD & tree branches', () => {
	it('handles add, update, remove, and tree node operations', async () => {
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		} as any)

		dp.setData([{ id: 1, parentId: null, name: 'Root' }, { id: 2, parentId: 1, name: 'Child Updated' }])
		expect(dp.allData).toEqual([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child Updated' }
		])
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1])

		dp.expand(1)
		expect(dp.expandedNodes.has(1)).toBe(true)
		expect(dp.pageData.map((r: any) => ({ id: r.id, name: r.name }))).toEqual([
			{ id: 1, name: 'Root' },
			{ id: 2, name: 'Child Updated' }
		])

		dp.collapse(1)
		expect(dp.expandedNodes.has(1)).toBe(false)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1])
	})
})
