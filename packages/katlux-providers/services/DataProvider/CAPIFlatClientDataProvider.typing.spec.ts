import { describe, it, expect } from 'vitest'
import { CAPIFlatClientDataProvider } from './CAPIFlatClientDataProvider'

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
})
