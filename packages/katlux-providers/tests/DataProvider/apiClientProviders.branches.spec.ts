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

		const sparse: any[] = [{ id: 1, name: 'A' }]
		sparse[2] = { id: 3, name: 'C' }
		dp.allData = sparse
		expect(dp.allData).toHaveLength(3)

		dp.setData([{ id: 10, name: 'X' }])
		expect(dp.allData).toHaveLength(1)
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
		dp.setData([{ id: 1, parentId: null, name: 'Root' }])
		expect(dp.allData).toHaveLength(1)
	})

	it('CAPIFlatClientDataProvider & CAPITreeClientDataProvider cover setAPIUrl, refresh, encryption, and mutations', async () => {
		const mockFetch = vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({ rows: [{ id: 1, parentId: null, name: 'A' }], rowCount: 1 }),
			text: async () => JSON.stringify({ rows: [{ id: 1, parentId: null, name: 'A' }], rowCount: 1 }),
			headers: new Headers({ 'content-type': 'application/json' }),
		})
		vi.stubGlobal('fetch', mockFetch)

		try {
			const flat = new CAPIFlatClientDataProvider({ apiUrl: 'https://example.com/api/flat', pageSize: 10 })
			flat.setContextKey('ctx-1')
			flat.setEncryption({ enabled: false, key: 'k1' } as any)
			flat.setEncryption({ enabled: false, key: 'k2' } as any)
			flat.clearEncryption()
			flat.clearEncryption()
			await flat.setAPIUrl('https://example.com/api/flat2')
			await flat.refresh(true)
			await flat.refresh(false)
			await flat.refreshData({ disableCache: true })
			flat.cancelPending()

			const tree = new CAPITreeClientDataProvider({ apiUrl: 'https://example.com/api/tree', pageSize: 10 })
			tree.setContextKey('ctx-2')
			tree.setEncryption({ enabled: false, key: 'k1' } as any)
			tree.clearEncryption()
			await tree.setAPIUrl('https://example.com/api/tree2')
			await tree.refresh(true)
			await tree.refresh(false)
			await tree.refreshData({ disableCache: true })
			tree.cancelPending()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})

