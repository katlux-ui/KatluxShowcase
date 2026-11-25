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
})

