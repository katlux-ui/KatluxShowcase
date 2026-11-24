import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import type { IDataResult } from '../../services/types'

describe('CAPITreeClientDataProvider Batch Ingestion Suite (TASK-054)', () => {
	const API_URL = '/api/categories'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('preserves unpaginated request when batchSize is false or undefined (default)', async () => {
		const provider = new CAPITreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			apiUrl: API_URL
		})

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const res: IDataResult = {
				rowCount: 2,
				rows: [
					{ id: 1, name: 'Root', parentId: null },
					{ id: 2, name: 'Child', parentId: 1 }
				]
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(registerSpy).toHaveBeenCalledTimes(1)
		expect(registerSpy.mock.calls[0][1]?.query).toBeUndefined()
		expect(provider.allData.length).toBe(2)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('sequentially queries batches and constructs hierarchical tree across batch boundaries', async () => {
		// 15 items in a tree hierarchy across 3 batches of 5 items
		const mockTreeNodes = [
			// Batch 1: Root nodes
			{ id: 1, name: 'Root A', parentId: null },
			{ id: 2, name: 'Root B', parentId: null },
			{ id: 3, name: 'Child A1', parentId: 1 },
			{ id: 4, name: 'Child A2', parentId: 1 },
			{ id: 5, name: 'Grandchild A1-1', parentId: 3 },
			// Batch 2: Children & Grandchildren
			{ id: 6, name: 'Child B1', parentId: 2 },
			{ id: 7, name: 'Child B2', parentId: 2 },
			{ id: 8, name: 'Grandchild B1-1', parentId: 6 },
			{ id: 9, name: 'Root C', parentId: null },
			{ id: 10, name: 'Child C1', parentId: 9 },
			// Batch 3: Remaining subtrees
			{ id: 11, name: 'Child C2', parentId: 9 },
			{ id: 12, name: 'Root D', parentId: null },
			{ id: 13, name: 'Child D1', parentId: 12 },
			{ id: 14, name: 'Child D2', parentId: 12 },
			{ id: 15, name: 'Grandchild D1-1', parentId: 13 }
		]

		const batchSize = 5
		const batchEvents: any[] = []
		const provider = new CAPITreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			apiUrl: API_URL,
			batchSize,
			pageSize: 10,
			expandedByDefault: true,
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const startIndex = (pageNumber - 1) * batchSize
			const rows = mockTreeNodes.slice(startIndex, startIndex + batchSize)
			const res: IDataResult = {
				rowCount: mockTreeNodes.length,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory.length).toBe(3)
		expect(queryHistory).toEqual([
			{ pageNumber: 1, pageSize: 5 },
			{ pageNumber: 2, pageSize: 5 },
			{ pageNumber: 3, pageSize: 5 }
		])

		expect(provider.allData.length).toBe(15)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.batchProgress).toEqual({
			loaded: 15,
			total: 15,
			percent: 100
		})

		// 3 batches emitted
		expect(batchEvents.length).toBe(3)
		expect(batchEvents[0].pageNumber).toBe(1)
		expect(batchEvents[2].pageNumber).toBe(3)
		expect(batchEvents[2].totalLoaded).toBe(15)

		// Verify tree hierarchy:
		// Child B1 (id: 6 from batch 2) should have depth 1 under Root B (id: 2 from batch 1)
		const node6 = (provider as any)._nodeMap.get(6)
		expect(node6).toBeDefined()
		expect(node6.depth).toBe(1)
		expect(node6.parentId).toBe(2)

		// Grandchild D1-1 (id: 15 from batch 3) should have depth 2 under Child D1 (id: 13) under Root D (id: 12)
		const node15 = (provider as any)._nodeMap.get(15)
		expect(node15).toBeDefined()
		expect(node15.depth).toBe(2)
		expect(node15.parentId).toBe(13)
	})

	it('aborts tree batch streaming on setAPIUrl() change', async () => {
		const provider = new CAPITreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			apiUrl: '/api/v1/tree',
			batchSize: 5
		})

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = options?.query?.pageNumber || 1
			if (pageNumber === 1) {
				const res: IDataResult = {
					rowCount: 20,
					rows: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `Node ${i + 1}`, parentId: null }))
				}
				;(provider.requestProvider as any).invokeDataReceivedCallback(res)
				return res
			}

			if (pageNumber === 2) {
				await provider.setAPIUrl('/api/v2/tree')
			}

			const res: IDataResult = {
				rowCount: 20,
				rows: Array.from({ length: 5 }, (_, i) => ({ id: i + 6, name: `Node ${i + 6}`, parentId: null }))
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(provider.apiUrl).toBe('/api/v2/tree')
		expect(provider.isBatchLoading).toBe(false)
	})

	it('stops after Batch 1 when batchLoad is onDemand in tree provider', async () => {
		const provider = new CAPITreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			apiUrl: API_URL,
			batchSize: 5,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const res: IDataResult = {
				rowCount: 20,
				rows: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `Node ${i + 1}`, parentId: null }))
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory.length).toBe(1)
		expect(queryHistory[0]).toEqual({ pageNumber: 1, pageSize: 5 })
		expect(provider.allData.length).toBe(5)
		expect((provider as any)._expectedRowCount).toBe(20)
		expect(provider.isBatchLoading).toBe(false)
	})
})
