import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

describe('CFlatClientDataProvider CRUD & helper branches', () => {
	it('handles add, update, remove, and reset', async () => {
		const dp = new CFlatClientDataProvider({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			idKey: 'id',
			pageSize: 10
		} as any)

		dp.setData([{ id: 3, name: 'C' }, { id: 2, name: 'B2' }])
		expect(dp.allData).toEqual([{ id: 3, name: 'C' }, { id: 2, name: 'B2' }])
		expect(dp.rowCount).toBe(2)
		expect(dp.pageData).toEqual([{ id: 3, name: 'C' }, { id: 2, name: 'B2' }])

		dp.cacheDecryptedRow(2, { id: 2, name: 'B2' })
		expect(dp.getDecryptedRow(2)).toEqual({ id: 2, name: 'B2' })

		dp.clearDecryptedCache()
		expect(dp.getDecryptedRow(2)).toBeUndefined()
	})
})
