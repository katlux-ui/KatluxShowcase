import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
	CAPIFlatClientDataProvider,
	CAPITreeClientDataProvider,
	CWebCryptoEncryptionProvider,
	EDataFilterOperator
} from '@katlux/providers'

describe('BUG-101: CAPIFlatClientDataProvider & CAPITreeClientDataProvider decryptedCache poisoning', () => {
	let encProvider: CWebCryptoEncryptionProvider
	const key = 'bug101-test-secret-key-32-bytes!!'

	beforeEach(async () => {
		encProvider = new CWebCryptoEncryptionProvider(key)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('CAPIFlatClientDataProvider matches unvisited-page rows when filtering with decryptedCache: true and no explicit preEncrypted', async () => {
		const plainRows = [
			{ id: 1, name: 'Alice', role: 'Admin' },
			{ id: 2, name: 'Bob', role: 'User' },
			{ id: 3, name: 'Charlie', role: 'User' },
			{ id: 4, name: 'Diana', role: 'Guest' }
		]
		const provider = new CAPIFlatClientDataProvider({
			apiUrl: '/api/users',
			pageSize: 2,
			encryption: {
				enabled: true,
				key,
				fields: ['name'],
				decryptedCache: true
			}
		})

		const encryptedRows = await (provider as any).encryptRows(plainRows as any)
		await provider.setData(encryptedRows as any)
		await provider.loadPageData()
		// Page 1 only visits rows 1 and 2; rows 3 and 4 are unvisited
		expect(provider.pageData.length).toBe(2)

		// Filter for 'Diana' which is on unvisited page 2
		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { name: 'Diana' }
		})
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(4)
		expect((provider.pageData[0] as any).name).toBe('Diana')
	})

	it('CAPITreeClientDataProvider matches unvisited-page nodes when filtering with decryptedCache: true and no explicit preEncrypted', async () => {
		const plainNodes = [
			{ id: 1, name: 'Root Alpha', parentId: null },
			{ id: 2, name: 'Root Beta', parentId: null },
			{ id: 3, name: 'Root Gamma', parentId: null },
			{ id: 4, name: 'Root Delta', parentId: null }
		]
		const provider = new CAPITreeClientDataProvider({
			apiUrl: '/api/tree',
			pageSize: 2,
			encryption: {
				enabled: true,
				key,
				fields: ['name'],
				decryptedCache: true
			}
		})

		const encryptedNodes = await (provider as any).encryptRows(plainNodes as any)
		await provider.setData(encryptedNodes as any)
		await provider.loadPageData()

		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { name: 'Root Delta' }
		})
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(1)
		expect((provider.pageData[0] as any).id).toBe(4)
		expect((provider.pageData[0] as any).name).toBe('Root Delta')
	})

	it('emits a warning rather than evaluating ciphertext when decrypted cache entries are unavailable', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const encryptedRows = [
			{ id: 1, name: await encProvider.encrypt('Alice') },
			{ id: 2, name: await encProvider.encrypt('Bob') }
		]

		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({
				data: encryptedRows,
				rowCount: encryptedRows.length
			})
		})
		vi.stubGlobal('fetch', fetchMock)

		const provider = new CAPIFlatClientDataProvider({
			apiUrl: '/api/users',
			pageSize: 2,
			encryption: {
				enabled: true,
				key,
				fields: ['name'],
				decryptedCache: false,
				aad: false as any
			}
		})

		await provider.setData(encryptedRows as any)
		await provider.loadPageData()

		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { name: 'Alice' }
		})

		expect(warnSpy).toHaveBeenCalled()
	})
})

