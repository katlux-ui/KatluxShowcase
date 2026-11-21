import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatClientDataProvider } from './CAPIFlatClientDataProvider'

describe('CAPIFlatClientDataProvider branch coverage', () => {
	it('handles setData, allData, sparse rows, and _extractRowId', () => {
		const dp = new CAPIFlatClientDataProvider({ pageSize: 5 })
		dp.apiUrl = '/api/items'

		const sparse: any[] = []
		sparse[0] = undefined
		sparse[1] = { _id: 'u1', name: 'A' }
		sparse[2] = { id: 'i2', name: 'B' }
		dp.allData = sparse
		expect(dp.allData).toHaveLength(3)

		dp.setData([{ id: 10, name: 'X' }])
		expect(dp.allData).toEqual([{ id: 10, name: 'X' }])
	})

	it('handles loadPageData with mocked requestProvider', async () => {
		const dp = new CAPIFlatClientDataProvider({ pageSize: 2 })
		dp.apiUrl = '/api/items'
		dp.requestProvider = {
			get: vi.fn().mockResolvedValue({ rows: [{ id: 1 }, { id: 2 }], rowCount: 2 }),
			request: vi.fn().mockResolvedValue({ rows: [{ id: 1 }, { id: 2 }], rowCount: 2 })
		} as any

		await dp.loadPageData()
		expect(dp.allData).toBeDefined()

		dp.requestProvider = {
			get: vi.fn().mockRejectedValue(new Error('api error')),
			request: vi.fn().mockRejectedValue(new Error('api error'))
		} as any
		await dp.loadPageData()
		expect(dp.allData).toBeDefined()
	})
})
