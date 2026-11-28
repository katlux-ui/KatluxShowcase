import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { ECacheStrategy } from '#providers/types'

describe('CAPIFlatClientDataProvider branch coverage', () => {
	it('handles setData, allData, _extractRowId, _resetIndexTrackers, and hasMore', () => {
		const dp = new CAPIFlatClientDataProvider({ apiUrl: '/api/items', pageSize: 5 })
		expect(dp.hasMore).toBe(false)

		dp.allData = [{ id: 1 }, undefined as any, { _id: 'm2' }]
		expect(dp.allData).toHaveLength(3)
		expect((dp as any)._extractRowId(null)).toBeUndefined()
		expect((dp as any)._extractRowId('str')).toBeUndefined()
		expect((dp as any)._extractRowId({ id: 10 })).toBe(10)
		expect((dp as any)._extractRowId({ _id: 'abc' })).toBe('abc')
		expect((dp as any)._extractRowId({})).toBeUndefined()

		dp.setData([{ id: 1 }, { id: 2 }])
		expect(dp.allData).toEqual([{ id: 1 }, { id: 2 }])
		expect(dp.rowCount).toBe(2)
	})

	it('handles _placeBatchRowsAt with empty, sparse, optimistic create/delete, and overwrite', () => {
		const dp = new CAPIFlatClientDataProvider({ apiUrl: '/api/items', pageSize: 5 })
		;(dp as any)._placeBatchRowsAt([], 0)
		expect(dp.allData).toEqual([])

		;(dp as any)._optimisticallyDeletedIds.add(2)
		;(dp as any)._optimisticallyCreatedIds.add(99)
		dp.allData = [{ id: 99, name: 'opt' }]

		;(dp as any)._placeBatchRowsAt([{ id: 1 }, { id: 2 }, { id: 3 }], 0)
		expect(dp.allData.some((r: any) => r?.id === 99)).toBe(true)
		expect(dp.allData.some((r: any) => r?.id === 1)).toBe(true)
		expect(dp.allData.some((r: any) => r?.id === 3)).toBe(true)
		expect(dp.allData.some((r: any) => r?.id === 2)).toBe(false)

		// Sparse placement
		;(dp as any)._placeBatchRowsAt([{ id: 5 }], 5)
		expect(dp.allData.length).toBeGreaterThanOrEqual(6)
		expect(dp.allData[5]).toEqual({ id: 5 })
	})

	it('handles encryption, refresh, refreshData, and CRUD mutations', async () => {
		const dp = new CAPIFlatClientDataProvider({
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 3000,
			refreshOnMutation: false,
		})
		dp.setEncryption({ enabled: true, key: 'secret-key-1234567890123456789012', kid: 'k1' })
		expect(dp.encryption).toEqual({ enabled: true, key: 'secret-key-1234567890123456789012', kid: 'k1' })
		dp.clearEncryption()
		expect(dp.encryption).toBeUndefined()

		const registerSpy = vi.spyOn(dp.requestProvider, 'registerRequest').mockResolvedValue({
			rows: [{ id: 1, name: 'A' }],
			rowCount: 1,
		} as any)

		// No apiUrl -> no-op
		await dp.delete([{ id: 1 }])
		await dp.create({ id: 2 })
		await dp.update({ id: 2 })
		expect(registerSpy).not.toHaveBeenCalled()

		await dp.setAPIUrl('/api/flat')
		expect(dp.apiUrl).toBe('/api/flat')
		expect(registerSpy).toHaveBeenCalledWith('/api/flat', expect.objectContaining({ disableCache: false }))

		registerSpy.mockClear()
		await dp.delete([])
		expect(registerSpy).not.toHaveBeenCalled()

		await dp.delete([{ id: 1 }])
		expect(registerSpy).toHaveBeenCalledTimes(1)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/flat', expect.objectContaining({
			method: 'DELETE',
			body: { id: [1] },
		}))

		await dp.create({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(2)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/flat', expect.objectContaining({
			method: 'POST',
			body: { id: 2 },
		}))

		await dp.update({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(3)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/flat', expect.objectContaining({
			method: 'PUT',
			body: { id: 2 },
		}))

		dp.refreshOnMutation = true
		registerSpy.mockClear()
		await dp.delete([{ id: 1 }])
		expect(registerSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'DELETE', body: { id: [1] } })

		registerSpy.mockClear()
		await dp.create({ id: 2 })
		expect(registerSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: { id: 2 } })

		registerSpy.mockClear()
		await dp.update({ id: 2 })
		expect(registerSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'PUT', body: { id: 2 } })

		registerSpy.mockClear()
		await dp.refresh(true)
		expect(registerSpy).toHaveBeenCalledWith('/api/flat', expect.objectContaining({ disableCache: true }))

		registerSpy.mockClear()
		await dp.refreshData({ disableCache: true })
		expect(registerSpy).toHaveBeenCalledWith('/api/flat', expect.objectContaining({ disableCache: true }))

		registerSpy.mockClear()
		await dp.refreshData()
		expect(registerSpy).toHaveBeenCalledWith('/api/flat', expect.objectContaining({ disableCache: false }))

		registerSpy.mockRestore()
	})

	it('handles delete in onDemand mode with optimistic deletion', async () => {
		const dp = new CAPIFlatClientDataProvider({
			apiUrl: '/api/flat',
			batchSize: 5,
			batchLoad: 'onDemand',
			refreshOnMutation: false,
		})
		vi.spyOn(dp.requestProvider, 'registerRequest').mockResolvedValue({
			rows: [{ id: 1, name: 'A' }],
			rowCount: 2,
		} as any)
		dp.allData = [{ id: 1, name: 'A' }, undefined as any]
		;(dp as any)._expectedRowCount = 2
		await dp.delete([{ id: 1 }, { id: 99 }])
		expect(dp.rowCount).toBe(0)
	})
})
