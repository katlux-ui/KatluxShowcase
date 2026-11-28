import { describe, it, expect } from 'vitest'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'

describe('CTreeClientDataProvider branch coverage', () => {
	it('handles clearDecryptedCache, invalidateDecryptedRow, and _appendUniqueTreeRows', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'uid',
			parentKey: 'pid',
			expandedByDefault: true,
			paginateBy: 'root'
		})

		const rootRow = { uid: 1, pid: null, name: 'Root' }
		const childRow = { uid: 2, pid: 1, name: 'Child' }
		dp.setData([rootRow, childRow])
		expect(dp.allData).toEqual([rootRow, childRow])

		dp.cacheDecryptedRow(rootRow, { uid: 1, pid: null, name: 'Root-Dec' })
		dp.cacheDecryptedRow(2, { uid: 2, pid: 1, name: 'Child-Dec' })
		dp.cacheDecryptedRow(99, { uid: 99, pid: null, name: 'Extra-Dec' })

		dp.invalidateDecryptedRow(null)
		expect(dp.getDecryptedRow(1)).toEqual({ uid: 1, pid: null, name: 'Root-Dec' })
		expect(dp.getDecryptedRow(2)).toEqual({ uid: 2, pid: 1, name: 'Child-Dec' })

		dp.invalidateDecryptedRow({ uid: 1 })
		expect(dp.getDecryptedRow(1)).toBeUndefined()
		expect(dp.getDecryptedRow(2)).toEqual({ uid: 2, pid: 1, name: 'Child-Dec' })

		dp.invalidateDecryptedRow(2)
		expect(dp.getDecryptedRow(2)).toBeUndefined()
		expect(dp.getDecryptedRow(99)).toEqual({ uid: 99, pid: null, name: 'Extra-Dec' })

		dp.clearDecryptedCache()
		expect(dp.getDecryptedRow(99)).toBeUndefined()

		expect((dp as any)._appendUniqueTreeRows([])).toBe(false)
		expect((dp as any)._appendUniqueTreeRows([{ uid: 1, pid: null }, { uid: 3, pid: 1 }])).toBe(true)
		expect(dp.allData.map((r: any) => r.uid)).toEqual([1, 2, 3])
	})
})
