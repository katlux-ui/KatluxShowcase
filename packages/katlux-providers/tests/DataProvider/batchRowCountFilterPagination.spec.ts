import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { getSSRData } from '../../services/hydration'
import { EDataFilterOperator } from '../../services/types'

vi.mock('../../services/hydration', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../services/hydration')>()
	return {
		...actual,
		getSSRData: vi.fn()
	}
})

vi.resetModules()
const { CAPITreeClientDataProvider: DynamicCAPITreeClientDataProvider } = await import('../../services/DataProvider/CAPITreeClientDataProvider')
const { getSSRData: dynamicGetSSRData } = await import('../../services/hydration')

describe('TASK-089: Active filter & root pagination batch rowCount', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('CFlatClientDataProvider: ensureRangeLoaded & loadBatch use _expectedRowCount when filter reduces rowCount', async () => {
		const onBatchLoaded = vi.fn()
		const rows = [
			{ id: 1, name: 'alpha', active: true },
			{ id: 2, name: 'beta', active: false },
			{ id: 3, name: 'gamma', active: false },
			{ id: 4, name: 'delta', active: true },
			{ id: 5, name: 'epsilon', active: false },
			{ id: 6, name: 'zeta', active: true }
		]

		const provider = new CFlatClientDataProvider({
			batchSize: 2,
			batchLoad: 'onDemand',
			onBatchLoaded
		})

		await provider.setData(rows)
		// Simulate active filter overwriting rowCount to 1 while _expectedRowCount remains 6
		provider.rowCount = 1

		await provider.ensureRangeLoaded(0, 6)

		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.loadedBatches.has(3)).toBe(true)
		const batch2Call = onBatchLoaded.mock.calls.find(c => c[0].pageNumber === 2)
		expect(batch2Call?.[0].rowCount).toBe(6)
	})

	it('CAPIFlatClientDataProvider: loadBatch emits _expectedRowCount in onBatchLoaded when filter reduces rowCount', async () => {
		vi.stubGlobal('window', {})
		const onBatchLoaded = vi.fn()
		const registerRequest = vi.fn(async (_url: string, opts: any) => {
			const page = opts?.query?.pageNumber ?? 1
			if (page === 1) {
				return {
					rows: [
						{ id: 1, active: true },
						{ id: 2, active: false }
					],
					rowCount: 4
				}
			}
			return {
				rows: [
					{ id: 3, active: true },
					{ id: 4, active: false }
				],
				rowCount: 4
			}
		})

		const provider = new CAPIFlatClientDataProvider({
			apiUrl: '/api/items',
			batchSize: 2,
			batchLoad: 'onDemand',
			onBatchLoaded
		})
		provider.requestProvider.registerRequest = registerRequest as any

		await provider.setFilter({ field: { active: true }, operator: EDataFilterOperator.Equal, active: true })
		;(provider as any)._expectedRowCount = 4
		provider.rowCount = 1
		provider.loadedBatches.add(1)

		await provider.loadBatch(2)
		const batch2Call = onBatchLoaded.mock.calls.find(c => c[0].pageNumber === 2)
		expect(batch2Call?.[0].rowCount).toBe(4)
	})

	it('CTreeClientDataProvider: _setDataBatchedTree sets _expectedRowCount so active filter does not stop streaming', async () => {
		const onBatchLoaded = vi.fn()
		const treeRows = [
			{ id: 1, parentId: null, name: 'root1', match: true },
			{ id: 2, parentId: 1, name: 'child1', match: false },
			{ id: 3, parentId: null, name: 'root2', match: true },
			{ id: 4, parentId: 3, name: 'child2', match: false }
		]

		const provider = new CTreeClientDataProvider({
			batchSize: 2,
			batchLoad: 'initially',
			paginateBy: 'root',
			onBatchLoaded
		})

		await provider.setFilter({ field: { match: true }, operator: EDataFilterOperator.Equal, active: true })
		await provider.setData(treeRows)

		// Wait for background streaming microtasks
		await new Promise(r => setTimeout(r, 30))

		expect((provider as any)._expectedRowCount).toBe(4)
		expect(provider.loadedBatches.has(2)).toBe(true)
	})

	it('CAPITreeClientDataProvider: _tryHydrateTreeFromSsr sets _expectedRowCount and _fetchBatchedTree streams remaining batches', async () => {
		vi.stubGlobal('window', {})
		vi.mocked(dynamicGetSSRData).mockReturnValue({
			rows: [
				{ id: 1, parentId: null, name: 'root1' },
				{ id: 2, parentId: 1, name: 'child1' }
			],
			rowCount: 4
		})

		const registerRequest = vi.fn(async (_url: string, opts?: any) => {
			const page = opts?.query?.pageNumber ?? 2
			if (page === 2) {
				return {
					rows: [
						{ id: 3, parentId: null, name: 'root2' },
						{ id: 4, parentId: 3, name: 'child2' }
					],
					rowCount: 4
				}
			}
			return { rows: [], rowCount: 4 }
		})

		const provider = new DynamicCAPITreeClientDataProvider({
			apiUrl: '/api/tree',
			contextKey: 'tree-ssr-key',
			batchSize: 2,
			batchLoad: 'initially',
			paginateBy: 'root',
			initialLoad: false
		})
		provider.requestProvider.registerRequest = registerRequest as any

		;(provider as any).initialLoad = true
		await (provider as any)._fetchBatchedTree((provider as any)._requestGeneration, (provider as any)._batchGeneration, false, true)
		await new Promise(r => setTimeout(r, 30))

		expect(registerRequest).toHaveBeenCalled()
		expect(provider.loadedBatches.has(2)).toBe(true)
	})
})
