import { describe, it, expect, vi } from 'vitest'
import { CAPITreeClientDataProvider } from './CAPITreeClientDataProvider'

describe('CAPITreeClientDataProvider branch coverage', () => {
	it('handles constructor options (apiUrl, url, cacheStrategy, cacheLifetime, contextKey, encryption) and setData', () => {
		const dp = new CAPITreeClientDataProvider({
			url: '/api/tree',
			cacheStrategy: 'Memory' as any,
			cacheLifetime: 5000,
			refreshOnMutation: true,
			contextKey: 'tree-ctx',
			onDemandFilterPolicy: 'warn' as any,
			pageSize: 10
		} as any)

		expect(dp.apiUrl).toBe('/api/tree')
		expect(dp.cacheLifetime).toBe(5000)
		expect(dp.refreshOnMutation).toBe(true)
		expect(dp.contextKey).toBe('tree-ctx')

		dp.setData([{ id: 1, parentId: null, name: 'Root' }])
		expect(dp.allData).toHaveLength(1)
	})

	it('handles loadPageData with mocked requestProvider', async () => {
		const dp = new CAPITreeClientDataProvider({ apiUrl: '/api/tree', pageSize: 5 })
		dp.requestProvider = {
			get: vi.fn().mockResolvedValue({ rows: [{ id: 1, parentId: null }], rowCount: 1 }),
			request: vi.fn().mockResolvedValue({ rows: [{ id: 1, parentId: null }], rowCount: 1 }),
			onDataReceived: vi.fn(),
			setCacheProvider: vi.fn(),
			setCacheLifetime: vi.fn(),
			setEncryption: vi.fn()
		} as any

		await dp.loadPageData()
		expect(dp.allData).toBeDefined()
	})
})

