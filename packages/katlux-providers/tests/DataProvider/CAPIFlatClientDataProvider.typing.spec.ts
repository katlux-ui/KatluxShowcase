import { describe, it, expect } from 'vitest'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'

interface IUserRow {
	id: number
	username: string
	email: string
}

describe('CAPIFlatClientDataProvider Generic Typing Tests', () => {
	it('instantiates cleanly with a strongly-typed generic row interface', () => {
		const provider = new CAPIFlatClientDataProvider<IUserRow>({
			idKey: 'id',
			pageSize: 10
		})

		const mockUsers: IUserRow[] = [
			{ id: 1, username: 'alice', email: 'alice@example.com' },
			{ id: 2, username: 'bob', email: 'bob@example.com' }
		]

		provider.setData(mockUsers)

		// pageData must be typed as IUserRow[]
		const firstUser: IUserRow = provider.pageData[0]
		expect(firstUser.username).toBe('alice')
		expect(provider.rowCount).toBe(2)
	})

	it('defaults to TDataRow when no generic argument is provided', () => {
		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id'
		})

		provider.setData([{ id: 99, customField: 'any-value' }])
		expect(provider.pageData[0].customField).toBe('any-value')
	})

	it('supports nextPage() and prevPage() pagination across pages', async () => {
		const provider = new CAPIFlatClientDataProvider<IUserRow>({
			idKey: 'id',
			pageSize: 2
		})

		const mockUsers: IUserRow[] = [
			{ id: 1, username: 'alice', email: 'alice@example.com' },
			{ id: 2, username: 'bob', email: 'bob@example.com' },
			{ id: 3, username: 'charlie', email: 'charlie@example.com' },
			{ id: 4, username: 'david', email: 'david@example.com' },
			{ id: 5, username: 'eve', email: 'eve@example.com' }
		]

		provider.setData(mockUsers)
		expect(provider.rowCount).toBe(5)
		expect(provider.currentPage).toBe(1)
		expect(provider.pageData.length).toBe(2)

		await provider.nextPage()
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData.length).toBe(2)
		expect(provider.pageData[0].username).toBe('charlie')

		await provider.nextPage()
		expect(provider.currentPage).toBe(3)
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].username).toBe('eve')

		await provider.prevPage()
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData[0].username).toBe('charlie')
	})

	it('fetches dataset from API once and performs pagination, filtering, and rowCount purely client-side', async () => {
		const provider = new CAPIFlatClientDataProvider<IUserRow>({
			idKey: 'id',
			pageSize: 10
		})

		const allUsers: IUserRow[] = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			username: `user_${i + 1}`,
			email: `user_${i + 1}@example.com`
		}))

		const mockFetch = vi.fn().mockResolvedValue({ rows: allUsers, rowCount: 30 })
		;(globalThis as any).$fetch = mockFetch

		// 1. Initial load - fetches dataset once
		await provider.setAPIUrl('/api/users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(provider.rowCount).toBe(30)
		expect(provider.allData.length).toBe(30)
		expect(provider.pageData.length).toBe(10)
		expect(provider.currentPage).toBe(1)

		// 2. Client-side pagination via nextPage - does NOT refetch from server
		await provider.nextPage()
		expect(mockFetch).toHaveBeenCalledTimes(1) // Still 1! Zero extra HTTP requests
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].username).toBe('user_11')
		expect(provider.pageData[9].username).toBe('user_20')
		expect(provider.rowCount).toBe(30)

		// 3. Client-side filtering updates rowCount to filtered count
		const { EDataFilterOperator } = await import('#providers/types')
		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { username: 'user_11' },
			active: true
		}, true)
		await provider.loadPageData()
		expect(provider.rowCount).toBe(1)
		expect(provider.filteredData.length).toBe(1)
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].username).toBe('user_11')
	})
})

