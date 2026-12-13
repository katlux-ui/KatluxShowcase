import { describe, it, expect, vi } from 'vitest'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('CAPITreeClientDataProvider — branch coverage', () => {
	it('constructs with options and supports setEncryption/clearEncryption', () => {
		const dp = new CAPITreeClientDataProvider({
			apiUrl: '/api/tree',
			parentKey: 'pid',
			idKey: 'uid',
			expandedByDefault: true,
			encryption: { enabled: true, fields: ['name'], key: 'k1' } as any,
		})
		expect(dp.parentKey).toBe('pid')
		expect(dp.idKey).toBe('uid')
		expect(dp.expandedByDefault).toBe(true)
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k1' })

		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		expect(dp.encryption).toEqual({ enabled: true, fields: ['name'], key: 'k2' })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('handles fetch errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Tree API down')))
		const dp = new CAPITreeClientDataProvider({ apiUrl: '/api/tree-fail' })
		await dp.loadPageData()
		expect(dp.pageData).toEqual([])
		expect(dp.rowCount).toBe(0)
		vi.unstubAllGlobals()
		errSpy.mockRestore()
	})

	it('loads tree data from API and supports expand/collapse, filtering, sorting, and refresh', async () => {
		const mockRows = [
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' },
			{ id: 3, parentId: null, name: 'Other' },
		]
		const fetchSpy = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ data: mockRows, rowCount: 3 }), {
			status: 200,
			headers: { 'content-type': 'application/json' },
		}))
		vi.stubGlobal('fetch', fetchSpy)
		try {
			const dp = new CAPITreeClientDataProvider({ apiUrl: '/api/tree', pageSize: 2 })
			dp.setData(mockRows)
			expect(dp.pageData).toHaveLength(2)
			expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 3])

			dp.expand(1)
			expect(dp.expandedNodes.has(1)).toBe(true)
			dp.collapse(1)
			expect(dp.expandedNodes.has(1)).toBe(false)
			dp.toggleNode(1)
			expect(dp.expandedNodes.has(1)).toBe(true)
			dp.collapseAll()
			expect(dp.expandedNodes.has(1)).toBe(false)

			await dp.setFilter({ active: true, operator: EDataFilterOperator.Equal, field: { name: 'Child' } }, true)
			expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])

			await dp.refresh(true)
			expect(fetchSpy).toHaveBeenCalled()
			expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])

			const allRows = await dp.fetchAll()
			expect(allRows.map((r: any) => r.id)).toEqual([1, 2, 3])

			const rangeRows = await dp.resolveRangeRows(0, 2)
			expect(rangeRows.map((r: any) => r.id)).toEqual([1, 2])

			dp.setSortList([{ field: 'name', direction: 'desc' }])
			expect(dp.hasPendingDebounce).toBe(true)
			dp.cancelPending()
			expect(dp.hasPendingDebounce).toBe(false)
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
