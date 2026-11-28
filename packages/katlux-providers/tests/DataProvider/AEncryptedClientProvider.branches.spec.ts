import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('AEncryptedClientProvider — branch coverage', () => {
	it('getDecryptedRow, cacheDecryptedRow, invalidateDecryptedRow, and clearDecryptedCache cover object/id/null branches', () => {
		const dp = new CFlatClientDataProvider({
			encryption: { enabled: true, fields: ['secret'], key: 'test-key' } as any,
		})

		expect(dp.getDecryptedRow(undefined)).toBeUndefined()
		expect(dp.getDecryptedRow(null)).toBeUndefined()
		expect(dp.getDecryptedRow(999)).toBeUndefined()

		const encObj = { id: 1, secret: { __encrypted: true } }
		const decObj = { id: 1, secret: 'plain' }

		// Ignores caching if decryptedRow still contains encrypted payload
		dp.cacheDecryptedRow(encObj, encObj)
		expect(dp.getDecryptedRow(encObj)).toBeUndefined()

		// Caches by object ref and id
		dp.cacheDecryptedRow(encObj, decObj)
		expect(dp.getDecryptedRow(encObj)).toEqual(decObj)
		expect(dp.getDecryptedRow(1)).toEqual(decObj)

		// Caches by primitive id
		dp.cacheDecryptedRow('42', { id: '42', secret: 'val' })
		expect(dp.getDecryptedRow('42')).toEqual({ id: '42', secret: 'val' })

		// Invalidate by object, by id, and by null
		dp.invalidateDecryptedRow(null)
		expect(dp.getDecryptedRow(1)).toEqual(decObj)
		expect(dp.getDecryptedRow('42')).toEqual({ id: '42', secret: 'val' })

		dp.invalidateDecryptedRow(encObj)
		expect(dp.getDecryptedRow(encObj)).toBeUndefined()
		expect(dp.getDecryptedRow(1)).toBeUndefined()
		expect(dp.getDecryptedRow('42')).toEqual({ id: '42', secret: 'val' })

		dp.cacheDecryptedRow(encObj, decObj)
		dp.invalidateDecryptedRow(1)
		expect(dp.getDecryptedRow(1)).toBeUndefined()
		expect(dp.getDecryptedRow(encObj)).toBeUndefined()
		expect(dp.getDecryptedRow('42')).toEqual({ id: '42', secret: 'val' })

		dp.clearDecryptedCache()
		expect(dp.getDecryptedRow('42')).toBeUndefined()
	})
})

