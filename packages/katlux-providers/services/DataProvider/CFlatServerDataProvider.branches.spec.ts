import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from './CFlatServerDataProvider'

describe('CFlatServerDataProvider branch coverage', () => {
	it('handles setEncryption, clearEncryption, setContextKey, and allData setter/getter', () => {
		const dp = new CFlatServerDataProvider({ pageSize: 5 })
		dp.setContextKey('ctx-1')
		expect(dp.contextKey).toBe('ctx-1')

		const enc1: any = { provider: { encrypt: vi.fn(), decrypt: vi.fn() }, fields: ['secret'] }
		const enc2: any = { provider: { encrypt: vi.fn(), decrypt: vi.fn() }, fields: ['other'] }
		dp.setEncryption(enc1)
		expect(dp.encryption).toBe(enc1)
		dp.setEncryption(enc2)
		expect(dp.encryption).toBe(enc2)
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()

		dp.allData = [{ id: 1 }]
		expect(dp.allData).toEqual([{ id: 1 }])
		dp.allData = null as any
		expect(dp.allData).toEqual([])
	})

	it('handles loadPageData with handler returning rows, null, and throwing errors', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		dp.pageDataHandler = vi.fn().mockResolvedValue({
			rows: [{ id: 1 }, { id: 2 }],
			rowCount: 4
		})
		await dp.loadPageData()
		expect(dp.pageData).toEqual([{ id: 1 }, { id: 2 }])
		expect(dp.rowCount).toBe(4)

		// Null result
		dp.pageDataHandler = vi.fn().mockResolvedValue(null)
		await dp.loadPageData()
		expect(dp.pageData).toHaveLength(2)

		// Error result
		dp.pageDataHandler = vi.fn().mockRejectedValue(new Error('network fail'))
		await dp.loadPageData()
		expect(dp.error).toBeInstanceOf(Error)
	})

	it('handles cancelPending and stale request superseding', async () => {
		const dp = new CFlatServerDataProvider({ pageSize: 2 })
		let resolveFirst!: (val: any) => void
		dp.pageDataHandler = vi.fn()
			.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r }))
			.mockImplementationOnce(async () => ({ rows: [{ id: 2 }], rowCount: 1 }))

		const p1 = dp.loadPageData()
		const p2 = dp.loadPageData()
		resolveFirst({ rows: [{ id: 1 }], rowCount: 1 })
		await Promise.all([p1, p2])
		expect(dp.pageData).toEqual([{ id: 2 }])

		dp.cancelPending()
	})
})
