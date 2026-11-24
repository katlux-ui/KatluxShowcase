import { describe, it, expect } from 'vitest'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'

describe('CTreeClientDataProvider branch coverage', () => {
	it('handles clearDecryptedCache, invalidateDecryptedRow, and _appendUniqueTreeRows', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'uid',
			parentKey: 'pid',
			expandedByDefault: true,
			paginateBy: 'root'
		})

		dp.setData([
			{ uid: 1, pid: null, name: 'Root' },
			{ uid: 2, pid: 1, name: 'Child' }
		])

		dp.invalidateDecryptedRow(null)
		dp.invalidateDecryptedRow({ uid: 1 })
		dp.invalidateDecryptedRow(2)
		dp.clearDecryptedCache()

		expect((dp as any)._appendUniqueTreeRows([])).toBe(false)
		expect((dp as any)._appendUniqueTreeRows([{ uid: 1, pid: null }, { uid: 3, pid: 1 }])).toBe(true)
		expect(dp.allData).toHaveLength(3)
	})
})
