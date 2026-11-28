import { describe, it, expect, vi } from 'vitest'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { ECacheStrategy, EDataFilterOperator } from '#providers/types'

describe('CAPITreeServerDataProvider branch coverage', () => {
	it('handles constructor options, encryption, refresh, refreshData, and mutations', async () => {
		const provider = new CAPITreeServerDataProvider({
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 5000,
			refreshOnMutation: false,
			encryption: { enabled: true, key: 'secret-key-1234567890123456789012', kid: 'k1' },
		})

		expect(provider.cacheStrategy).toBe(ECacheStrategy.Memory)
		expect(provider.cacheLifetime).toBe(5000)
		expect(provider.refreshOnMutation).toBe(false)
		expect(provider.encryption).toEqual({ enabled: true, key: 'secret-key-1234567890123456789012', kid: 'k1' })

		provider.setEncryption({ enabled: false })
		expect(provider.encryption).toEqual({ enabled: false })
		provider.clearEncryption()
		expect(provider.encryption).toBeUndefined()

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockResolvedValue({
			rows: [{ id: 1, name: 'Node 1' }],
			rowCount: 1,
		} as any)

		// Mutations without apiUrl are no-ops
		await provider.delete([{ id: 1 }])
		await provider.create({ id: 2 })
		await provider.update({ id: 2 })
		expect(registerSpy).not.toHaveBeenCalled()

		await provider.setAPIUrl('/api/tree')
		expect(provider.apiUrl).toBe('/api/tree')
		expect(provider.contextKey).toBe('/api/tree')
		expect(provider.pageData).toEqual([{ id: 1, name: 'Node 1' }])
		expect(provider.rowCount).toBe(1)

		// Delete with empty items is a no-op
		registerSpy.mockClear()
		await provider.delete([])
		expect(registerSpy).not.toHaveBeenCalled()

		// Mutations with refreshOnMutation: false
		await provider.delete([{ id: 1 }])
		expect(registerSpy).toHaveBeenCalledTimes(1)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/tree', expect.objectContaining({
			method: 'DELETE',
			body: { id: [1] },
		}))

		await provider.create({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(2)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/tree', expect.objectContaining({
			method: 'POST',
			body: { id: 2 },
		}))

		await provider.update({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(3)
		expect(registerSpy).toHaveBeenLastCalledWith('/api/tree', expect.objectContaining({
			method: 'PUT',
			body: { id: 2 },
		}))

		// Enable refreshOnMutation and test cachePrefix removal + refresh(true)
		provider.refreshOnMutation = true
		const removeByPrefixSpy = provider.requestProvider.cacheProvider
			? vi.spyOn(provider.requestProvider.cacheProvider, 'removeByPrefix').mockResolvedValue(undefined)
			: null

		registerSpy.mockClear()
		await provider.delete([{ id: 1 }])
		expect(registerSpy).toHaveBeenCalledTimes(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'DELETE', body: { id: [1] } })
		expect(registerSpy.mock.calls[1]?.[1]).toMatchObject({ disableCache: true })
		if (removeByPrefixSpy) {
			expect(removeByPrefixSpy).toHaveBeenCalledWith('/api/tree', provider.context)
		}

		registerSpy.mockClear()
		await provider.create({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: { id: 2 } })
		expect(registerSpy.mock.calls[1]?.[1]).toMatchObject({ disableCache: true })

		registerSpy.mockClear()
		await provider.update({ id: 2 })
		expect(registerSpy).toHaveBeenCalledTimes(2)
		expect(registerSpy.mock.calls[0]?.[1]).toMatchObject({ method: 'PUT', body: { id: 2 } })
		expect(registerSpy.mock.calls[1]?.[1]).toMatchObject({ disableCache: true })

		registerSpy.mockClear()
		await provider.refresh(true)
		expect(registerSpy).toHaveBeenCalledWith('/api/tree', expect.objectContaining({ disableCache: true }))

		registerSpy.mockClear()
		await provider.refreshData({ disableCache: true })
		expect(registerSpy).toHaveBeenCalledWith('/api/tree', expect.objectContaining({ disableCache: true }))

		registerSpy.mockClear()
		await provider.refreshData()
		expect(registerSpy).toHaveBeenCalledWith('/api/tree', expect.objectContaining({ disableCache: undefined }))

		// Filter active vs sideChannel
		registerSpy.mockClear()
		await provider.setFilter({ operator: EDataFilterOperator.In, field: { name: 'Node' }, active: true }, true)
		expect(registerSpy).toHaveBeenCalledWith('/api/tree', expect.objectContaining({
			query: expect.objectContaining({
				filter: expect.objectContaining({ operator: EDataFilterOperator.In, field: { name: 'Node' } }),
			}),
		}))

		registerSpy.mockClear()
		await provider.loadPageData({ sideChannel: true } as any)
		expect(registerSpy).toHaveBeenCalledWith('/api/tree', expect.objectContaining({
			sideChannel: true,
			_generation: undefined,
		}))

		registerSpy.mockRestore()
	})
})
