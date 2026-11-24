import { describe, it, expect, vi } from 'vitest'
import { CAPITreeServerDataProvider } from '../../services/DataProvider/CAPITreeServerDataProvider'
import { ECacheStrategy, EDataFilterOperator } from '../../services/types'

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

		provider.setEncryption({ enabled: false })
		provider.clearEncryption()

		// Mutations without apiUrl are no-ops
		await provider.delete([{ id: 1 }])
		await provider.create({ id: 2 })
		await provider.update({ id: 2 })

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockResolvedValue({
			rows: [{ id: 1, name: 'Node 1' }],
			rowCount: 1,
		} as any)

		await provider.setAPIUrl('/api/tree')
		expect(provider.apiUrl).toBe('/api/tree')
		expect(provider.contextKey).toBe('/api/tree')

		// Delete with empty items is a no-op
		await provider.delete([])

		// Mutations with refreshOnMutation: false
		await provider.delete([{ id: 1 }])
		await provider.create({ id: 2 })
		await provider.update({ id: 2 })

		// Enable refreshOnMutation and test cachePrefix removal + refresh(true)
		provider.refreshOnMutation = true
		if (provider.requestProvider.cacheProvider) {
			vi.spyOn(provider.requestProvider.cacheProvider, 'removeByPrefix').mockResolvedValue(undefined)
		}

		await provider.delete([{ id: 1 }])
		await provider.create({ id: 2 })
		await provider.update({ id: 2 })

		await provider.refresh(true)
		await provider.refreshData({ disableCache: true })
		await provider.refreshData()

		// Filter active vs inactive
		await provider.setFilter({ operator: EDataFilterOperator.In, field: { name: 'Node' }, active: true })
		await provider.loadPageData({ sideChannel: true } as any)

		registerSpy.mockRestore()
	})
})
