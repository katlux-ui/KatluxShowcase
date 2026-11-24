import { describe, it, expect } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'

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

	it('supports hasMore, nextPage(), and loadMore() for virtual and infinite scrolling', async () => {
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
		expect(provider.hasMore).toBe(true)

		await provider.nextPage()
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData.length).toBe(2)
		expect(provider.pageData[0].username).toBe('charlie')
		expect(provider.hasMore).toBe(true)

		await provider.loadMore()
		expect(provider.currentPage).toBe(3)
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].username).toBe('eve')
		expect(provider.hasMore).toBe(false)
	})

	it('fetches dataset from API once and performs pagination, filtering, and rowCount purely client-side (BUG-021)', async () => {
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
		expect(provider.hasMore).toBe(true)

		// 2. Client-side pagination via loadMore / nextPage - does NOT refetch from server
		await provider.loadMore()
		expect(mockFetch).toHaveBeenCalledTimes(1) // Still 1! Zero extra HTTP requests
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].username).toBe('user_11')
		expect(provider.pageData[9].username).toBe('user_20')
		expect(provider.rowCount).toBe(30)
		expect(provider.hasMore).toBe(true)

		// 3. Client-side filtering updates rowCount to filtered count
		const { EDataFilterOperator } = await import('../../services/types')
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

	it('server provider accumulates rows on loadMore without shifting or vanishing rows (BUG-021)', async () => {
		const { CFlatServerDataProvider } = await import('../../services/DataProvider/CFlatServerDataProvider')
		const provider = new CFlatServerDataProvider<IUserRow>({
			idKey: 'id',
			pageSize: 10
		})

		await provider.setPageDataHandler(async (currentPage, pageSize) => {
			const start = (currentPage - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({
				id: start + i + 1,
				username: `server_user_${start + i + 1}`,
				email: `server_user_${start + i + 1}@example.com`
			}))
			return { rows, rowCount: 40 }
		})

		// Page 1 initial
		expect(provider.rowCount).toBe(40)
		expect(provider.allData.length).toBe(10)
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].username).toBe('server_user_1')
		expect(provider.hasMore).toBe(true)

		// loadMore accumulates page 2 without mutating currentPage (BUG-072)
		await provider.loadMore()
		expect(provider.currentPage).toBe(1)
		expect(provider.allData.length).toBe(20)
		expect(provider.pageData.length).toBe(20)
		expect(provider.allData[0].username).toBe('server_user_1')
		expect(provider.allData[19].username).toBe('server_user_20')
		expect(provider.hasMore).toBe(true)
	})
})

