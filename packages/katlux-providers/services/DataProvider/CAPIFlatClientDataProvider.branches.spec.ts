import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatClientDataProvider } from './CAPIFlatClientDataProvider'

describe('CAPIFlatClientDataProvider — branch coverage', () => {
	it('constructs with url and options and handles setEncryption/clearEncryption', () => {
		const dp = new CAPIFlatClientDataProvider({
			url: '/api/items',
			idKey: 'uid',
			encryption: { enabled: true, fields: ['name'], key: 'k1' } as any,
		})
		expect(dp.idKey).toBe('uid')
		dp.setEncryption({ enabled: true, fields: ['name'], key: 'k2' } as any)
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()
	})

	it('handles fetch errors gracefully', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('API down')))
		const dp = new CAPIFlatClientDataProvider({ url: '/api/fail' })
		await dp.loadPageData()
		expect(dp.pageData).toEqual([])
		vi.unstubAllGlobals()
		errSpy.mockRestore()
	})

	it('loads data from API and supports pagination, sorting, filtering, refresh, and loadMore', async () => {
		const mockRows = [
			{ id: 1, name: 'Alpha', score: 10 },
			{ id: 2, name: 'Beta', score: 20 },
			{ id: 3, name: 'Gamma', score: 30 },
		]
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			headers: { get: () => 'application/json' },
			text: async () => JSON.stringify({ data: mockRows, rowCount: 3 }),
			json: async () => ({ data: mockRows, rowCount: 3 }),
		}))
		try {
			const dp = new CAPIFlatClientDataProvider({ apiUrl: '/api/items', pageSize: 2 })
			dp.setData(mockRows)
			expect(dp.pageData).toHaveLength(2)
			expect(dp.rowCount).toBe(3)
			expect(dp.hasMore).toBe(true)

			await dp.loadMore()
			expect(dp.pageData.length).toBeGreaterThanOrEqual(1)
			expect(dp.hasMore).toBe(false)

			dp.setCurrentPage(2)
			expect(dp.pageData).toHaveLength(1)

			dp.sortList = [{ field: 'score', direction: 'desc' }]
			expect(dp.pageData[0].id).toBe(3)

			dp.setFilter({ active: true, logic: 'AND', rules: [{ field: 'name', operator: 'eq', value: 'Beta' }] })
			expect(dp.pageData).toHaveLength(1)

			await dp.refresh(true)
			expect(dp.rowCount).toBe(3)

			expect(await dp.fetchAll()).toBeDefined()
			expect(await dp.resolveRangeRows(0, 2)).toBeDefined()
			dp.cancelPending()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
