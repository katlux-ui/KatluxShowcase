import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { ECacheStrategy } from '../../services/types'

describe('CAPIFlatClientDataProvider & CAPITreeClientDataProvider branch coverage', () => {
	it('CAPIFlatClientDataProvider handles setData, sparse allData, and options', () => {
		const dp = new CAPIFlatClientDataProvider({
			apiUrl: 'https://example.com/api/items',
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 5000,
			contextKey: 'items-ctx',
			idKey: 'id'
		})

		expect(dp.apiUrl).toBe('https://example.com/api/items')
		expect(dp.cacheStrategy).toBe(ECacheStrategy.Memory)
		expect(dp.cacheLifetime).toBe(5000)
		expect(dp.contextKey).toBe('items-ctx')
		expect(dp.idKey).toBe('id')

		const sparse: any[] = [{ id: 1, name: 'A' }]
		sparse[2] = { id: 3, name: 'C' }
		dp.allData = sparse
		expect(dp.allData).toHaveLength(3)
		expect(dp.allData[0]).toEqual({ id: 1, name: 'A' })
		expect(dp.allData[1]).toBeUndefined()
		expect(dp.allData[2]).toEqual({ id: 3, name: 'C' })

		dp.setData([{ id: 10, name: 'X' }])
		expect(dp.allData).toEqual([{ id: 10, name: 'X' }])
		expect(dp.rowCount).toBe(1)
		expect(dp.pageData).toEqual([{ id: 10, name: 'X' }])
	})

	it('CAPITreeClientDataProvider handles setData, url alias, cacheStrategy, and contextKey', () => {
		const dp = new CAPITreeClientDataProvider({
			url: 'https://example.com/api/tree',
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 1000,
			contextKey: 'tree-ctx',
			refreshOnMutation: true
		} as any)

		expect(dp.apiUrl).toBe('https://example.com/api/tree')
		expect(dp.cacheStrategy).toBe(ECacheStrategy.Memory)
		expect(dp.cacheLifetime).toBe(1000)
		expect(dp.contextKey).toBe('tree-ctx')
		expect(dp.refreshOnMutation).toBe(true)

		dp.setData([{ id: 1, parentId: null, name: 'Root' }])
		expect(dp.allData).toEqual([{ id: 1, parentId: null, name: 'Root' }])
		expect(dp.pageData).toHaveLength(1)
		expect(dp.pageData[0]).toMatchObject({ id: 1, name: 'Root' })
	})

	it('CAPIFlatClientDataProvider & CAPITreeClientDataProvider cover setAPIUrl, refresh, encryption, and mutations', async () => {
		const payload = { rows: [{ id: 1, parentId: null, name: 'A' }], rowCount: 1 }
		const mockFetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify(payload), {
			status: 200,
			headers: { 'content-type': 'application/json' },
		}))
		vi.stubGlobal('fetch', mockFetch)

		try {
			const flat = new CAPIFlatClientDataProvider({ apiUrl: 'https://example.com/api/flat', pageSize: 10 })
			flat.setContextKey('ctx-1')
			expect(flat.contextKey).toBe('ctx-1')

			flat.setEncryption({ enabled: false, key: 'k1' } as any)
			expect(flat.encryption).toEqual({ enabled: false, key: 'k1' })
			flat.setEncryption({ enabled: false, key: 'k2' } as any)
			expect(flat.encryption).toEqual({ enabled: false, key: 'k2' })
			flat.clearEncryption()
			expect(flat.encryption).toBeUndefined()
			flat.clearEncryption()
			expect(flat.encryption).toBeUndefined()

			mockFetch.mockClear()
			await flat.setAPIUrl('https://example.com/api/flat2')
			expect(flat.apiUrl).toBe('https://example.com/api/flat2')
			expect(flat.allData).toEqual([{ id: 1, parentId: null, name: 'A' }])
			expect(flat.rowCount).toBe(1)
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(String(mockFetch.mock.calls[0]?.[0])).toContain('https://example.com/api/flat2')

			await flat.refresh(true)
			expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(2)
			expect(flat.allData).toEqual([{ id: 1, parentId: null, name: 'A' }])

			const callsBeforeSoftRefresh = mockFetch.mock.calls.length
			await flat.refresh(false)
			expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(callsBeforeSoftRefresh)
			expect(flat.pageData).toEqual([{ id: 1, parentId: null, name: 'A' }])

			const callsBeforeRefreshData = mockFetch.mock.calls.length
			await flat.refreshData({ disableCache: true })
			expect(mockFetch.mock.calls.length).toBeGreaterThan(callsBeforeRefreshData)
			expect(flat.rowCount).toBe(1)

			flat.setSortList([{ field: 'name', direction: 'desc' }])
			expect(flat.hasPendingDebounce).toBe(true)
			flat.cancelPending()
			expect(flat.hasPendingDebounce).toBe(false)

			const tree = new CAPITreeClientDataProvider({ apiUrl: 'https://example.com/api/tree', pageSize: 10 })
			tree.setContextKey('ctx-2')
			expect(tree.contextKey).toBe('ctx-2')

			tree.setEncryption({ enabled: false, key: 'k1' } as any)
			expect(tree.encryption).toEqual({ enabled: false, key: 'k1' })
			tree.clearEncryption()
			expect(tree.encryption).toBeUndefined()

			const callsBeforeTreeUrl = mockFetch.mock.calls.length
			await tree.setAPIUrl('https://example.com/api/tree2')
			expect(tree.apiUrl).toBe('https://example.com/api/tree2')
			expect(mockFetch.mock.calls.length).toBeGreaterThan(callsBeforeTreeUrl)
			expect(String(mockFetch.mock.calls[mockFetch.mock.calls.length - 1]?.[0])).toContain('https://example.com/api/tree2')
			expect(tree.allData).toEqual([{ id: 1, parentId: null, name: 'A' }])

			const callsBeforeTreeHard = mockFetch.mock.calls.length
			await tree.refresh(true)
			expect(mockFetch.mock.calls.length).toBeGreaterThan(callsBeforeTreeHard)
			expect(tree.pageData).toHaveLength(1)
			expect(tree.pageData[0]).toMatchObject({ id: 1, name: 'A' })

			await tree.refresh(false)
			expect(tree.pageData).toHaveLength(1)

			const callsBeforeTreeRefreshData = mockFetch.mock.calls.length
			await tree.refreshData({ disableCache: true })
			expect(mockFetch.mock.calls.length).toBeGreaterThan(callsBeforeTreeRefreshData)
			expect(tree.allData).toHaveLength(1)

			tree.setSortList([{ field: 'name', direction: 'desc' }])
			expect(tree.hasPendingDebounce).toBe(true)
			tree.cancelPending()
			expect(tree.hasPendingDebounce).toBe(false)
		} finally {
			vi.unstubAllGlobals()
		}
	})
})

