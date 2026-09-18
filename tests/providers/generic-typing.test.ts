import { describe, it, expect } from 'vitest'
import {
	CFlatClientDataProvider,
	CTreeClientDataProvider,
	CFlatServerDataProvider,
	ADataProvider,
	type TDataRow
} from '../../packages/katlux-providers/services'

interface IUser {
	id: number
	name: string
	email: string
	role: 'admin' | 'user'
}

interface ICategoryNode {
	id: number
	parentId: number | null
	title: string
	level: number
}

describe('Strict TypeScript Generic Typing Tests (DEBT-003)', () => {
	it('supports typed rows with CFlatClientDataProvider<IUser>', () => {
		const userProvider = new CFlatClientDataProvider<IUser>({
			pageSize: 2
		})

		const sampleUsers: IUser[] = [
			{ id: 1, name: 'Alice', email: 'alice@example.com', role: 'admin' },
			{ id: 2, name: 'Bob', email: 'bob@example.com', role: 'user' },
			{ id: 3, name: 'Charlie', email: 'charlie@example.com', role: 'user' }
		]

		userProvider.setData(sampleUsers)

		// Type assertion & runtime checks
		expect(userProvider.pageData.length).toBe(2)
		const firstUser: IUser = userProvider.pageData[0]
		expect(firstUser.name).toBe('Alice')
		expect(firstUser.role).toBe('admin')

		// selectedRows typing
		userProvider.setSelectedRows([firstUser])
		expect(userProvider.selectedRows[0].email).toBe('alice@example.com')
	})

	it('supports typed rows with CTreeClientDataProvider<ICategoryNode>', () => {
		const categoryProvider = new CTreeClientDataProvider<ICategoryNode>({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})

		const categories: ICategoryNode[] = [
			{ id: 1, parentId: null, title: 'Electronics', level: 1 },
			{ id: 2, parentId: 1, title: 'Laptops', level: 2 },
			{ id: 3, parentId: 2, title: 'Gaming Laptops', level: 3 }
		]

		categoryProvider.setData(categories)

		expect(categoryProvider.visibleRows.length).toBe(3)
		const rootNode = categoryProvider.visibleRows[0]
		expect(rootNode.data.title).toBe('Electronics')
		expect(rootNode.data.level).toBe(1)
	})

	it('defaults backwards-compatibly to TDataRow when no generic parameter is specified', () => {
		const untypedProvider = new CFlatClientDataProvider()
		untypedProvider.setData([{ id: 100, customField: 'anything' }])

		const row: TDataRow = untypedProvider.pageData[0]
		expect(row.customField).toBe('anything')
	})

	it('supports typed handlers with CFlatServerDataProvider<IUser>', async () => {
		const serverProvider = new CFlatServerDataProvider<IUser>()
		serverProvider.setPageDataHandler(async (page, size) => {
			return {
				rowCount: 1,
				rows: [{ id: 42, name: 'Server Alice', email: 'alice@srv.com', role: 'admin' }]
			}
		})

		await serverProvider.loadPageData()

		expect(serverProvider.pageData.length).toBe(1)
		const user: IUser = serverProvider.pageData[0]
		expect(user.name).toBe('Server Alice')
		expect(user.role).toBe('admin')
	})
})
