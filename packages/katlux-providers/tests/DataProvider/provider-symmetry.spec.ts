import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'

describe('Provider Symmetry: CAPIFlatClientDataProvider & CAPITreeClientDataProvider with custom idKey', () => {
	it('CAPIFlatClientDataProvider update and delete use custom idKey (not hardcoded id)', async () => {
		const provider = new CAPIFlatClientDataProvider({
			idKey: 'itemCode'
		})

		provider.allData = [
			{ itemCode: 'A100', name: 'Item A' },
			{ itemCode: 'B200', name: 'Item B' }
		]
		provider.loadPageData()

		// Mock API request to not make real HTTP calls
		provider.requestProvider.registerRequest = vi.fn().mockResolvedValue({
			success: true,
			item: { itemCode: 'A100', name: 'Updated Item A' }
		}) as any
		provider.apiUrl = '/api/items'

		// 1. Update item with custom idKey
		await provider.update({ itemCode: 'A100', name: 'Updated Item A' })
		expect(provider.allData[0].name).toBe('Updated Item A')
		expect(provider.pageData[0].name).toBe('Updated Item A')

		// 2. Delete item with custom idKey
		provider.requestProvider.registerRequest = vi.fn().mockResolvedValue({ success: true }) as any
		await provider.delete([{ itemCode: 'B200' }])

		expect(provider.allData.find(r => r.itemCode === 'B200')).toBeUndefined()
		expect(provider.pageData.find(r => r.itemCode === 'B200')).toBeUndefined()
	})

	it('CAPITreeClientDataProvider create and delete trigger reactivity and update view', async () => {
		const provider = new CAPITreeClientDataProvider({
			idKey: 'nodeCode'
		})

		provider.setData([
			{ nodeCode: 'N1', parentId: null, name: 'Root 1' }
		])
		provider.apiUrl = '/api/tree'

		// Mock create
		provider.requestProvider.registerRequest = vi.fn().mockResolvedValue({
			success: true,
			item: { nodeCode: 'N2', parentId: null, name: 'Root 2' }
		}) as any

		await provider.create({ nodeCode: 'N2', parentId: null, name: 'Root 2' })
		expect(provider.allData.length).toBe(2)
		expect(provider.allData.find(r => r.nodeCode === 'N2')).toBeDefined()
		expect(provider.pageData.find(r => r.nodeCode === 'N2')).toBeDefined()

		// Mock update
		provider.requestProvider.registerRequest = vi.fn().mockResolvedValue({
			success: true,
			item: { nodeCode: 'N2', parentId: null, name: 'Updated Root 2' }
		}) as any
		await provider.update({ nodeCode: 'N2', parentId: null, name: 'Updated Root 2' })
		expect(provider.allData.find(r => r.nodeCode === 'N2')?.name).toBe('Updated Root 2')
		expect(provider.pageData.find(r => r.nodeCode === 'N2')?.name).toBe('Updated Root 2')

		// Mock delete
		provider.requestProvider.registerRequest = vi.fn().mockResolvedValue({ success: true }) as any
		await provider.delete([{ nodeCode: 'N2' }])
		expect(provider.allData.length).toBe(1)
		expect(provider.allData.find(r => r.nodeCode === 'N2')).toBeUndefined()
		expect(provider.pageData.find(r => r.nodeCode === 'N2')).toBeUndefined()
	})
})
