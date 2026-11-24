import { describe, it, expect, vi } from 'vitest'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'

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

		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('handles fetch errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Tree API down')))
		const dp = new CAPITreeClientDataProvider({ apiUrl: '/api/tree-fail' })
		await dp.loadPageData()
		expect(dp.pageData).toEqual([])
		vi.unstubAllGlobals()
		errSpy.mockRestore()
	})

	it('loads tree data from API and supports expand/collapse, filtering, sorting, and refresh', async () => {
		const mockRows = [
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' },
			{ id: 3, parentId: null, name: 'Other' },
		]
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			headers: { get: () => 'application/json' },
			text: async () => JSON.stringify({ data: mockRows, rowCount: 3 }),
			json: async () => ({ data: mockRows, rowCount: 3 }),
		}))
		try {
			const dp = new CAPITreeClientDataProvider({ apiUrl: '/api/tree', pageSize: 2 })
			dp.setData(mockRows)
			expect(dp.pageData).toHaveLength(2)

			dp.expand(1)
			expect(dp.expandedNodes.has(1)).toBe(true)
			dp.collapse(1)
			expect(dp.expandedNodes.has(1)).toBe(false)
			dp.toggleNode(1)
			expect(dp.expandedNodes.has(1)).toBe(true)
			dp.collapseAll()
			expect(dp.expandedNodes.has(1)).toBe(false)

			dp.setFilter({ active: true, operator: 'eq' as any, field: { name: 'Child' } })
			expect(dp.pageData.length).toBeGreaterThanOrEqual(1)

			await dp.refresh(true)
			expect(dp.pageData.length).toBeGreaterThanOrEqual(1)

			expect(await dp.fetchAll()).toBeDefined()
			expect(await dp.resolveRangeRows(0, 2)).toBeDefined()
			dp.cancelPending()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
