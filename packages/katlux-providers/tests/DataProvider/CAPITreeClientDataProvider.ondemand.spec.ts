import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { EDataFilterOperator } from '#providers/types'
import type { IDataResult, IBatchLoadedEvent } from '#providers/types'

interface ICategoryNode {
	id: number
	name: string
	parentId: number | null
}

describe('CAPITreeClientDataProvider On-Demand Batch Loading Suite (TASK-055)', () => {
	const API_URL = '/api/categories'
	const TOTAL_NODES = 20
	const BATCH_SIZE = 5

	const mockNodes: ICategoryNode[] = [
		// Batch 1: Root nodes 1, 2 and children
		{ id: 1, name: 'Root 1', parentId: null },
		{ id: 2, name: 'Root 2', parentId: null },
		{ id: 3, name: 'Child 1.1', parentId: 1 },
		{ id: 4, name: 'Child 1.2', parentId: 1 },
		{ id: 5, name: 'Child 2.1', parentId: 2 },
		// Batch 2: Root 3 and children
		{ id: 6, name: 'Root 3', parentId: null },
		{ id: 7, name: 'Child 3.1', parentId: 6 },
		{ id: 8, name: 'Child 3.2', parentId: 6 },
		{ id: 9, name: 'Grandchild 3.1.1', parentId: 7 },
		{ id: 10, name: 'Child 2.2', parentId: 2 },
		// Batch 3: Root 4 and descendants
		{ id: 11, name: 'Root 4', parentId: null },
		{ id: 12, name: 'Child 4.1', parentId: 11 },
		{ id: 13, name: 'Child 4.2', parentId: 11 },
		{ id: 14, name: 'Grandchild 4.1.1', parentId: 12 },
		{ id: 15, name: 'Grandchild 4.1.2', parentId: 12 },
		// Batch 4: Root 5 and descendants
		{ id: 16, name: 'Root 5', parentId: null },
		{ id: 17, name: 'Child 5.1', parentId: 16 },
		{ id: 18, name: 'Child 5.2', parentId: 16 },
		{ id: 19, name: 'Grandchild 5.1.1', parentId: 17 },
		{ id: 20, name: 'Grandchild 5.2.1', parentId: 18 }
	]

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('1. Initial Load: only requests batch 1 initially and preserves loadedBatches registry', async () => {
		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const start = (pageNumber - 1) * BATCH_SIZE
			const rows = mockNodes.slice(start, start + BATCH_SIZE)
			const res: IDataResult<ICategoryNode> = {
				rowCount: TOTAL_NODES,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory.length).toBe(1)
		expect(queryHistory[0]).toEqual({ pageNumber: 1, pageSize: 5 })
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.size).toBe(1)
		expect(provider.allData.length).toBe(5)
		expect(provider.hasMissingBatches()).toBe(true)
		expect(provider.isFullyLoaded()).toBe(false)
	})

	it('2. Hierarchy Construction: on-demand batch ingestion resolves parent-child node relationships across batches', async () => {
		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand'
		})

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const start = (pageNumber - 1) * BATCH_SIZE
			const rows = mockNodes.slice(start, start + BATCH_SIZE)
			const res: IDataResult<ICategoryNode> = {
				rowCount: TOTAL_NODES,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(provider.allData.length).toBe(5)

		// Batch 1 has Root 2 (id: 2) and Child 2.1 (id: 5).
		// Batch 2 contains Child 2.2 (id: 10), which belongs to Root 2.
		await provider.loadBatch(2)

		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.allData.length).toBe(10)

		// Expand Root 2
		provider.toggleNode(2)
		const visible = provider.allVisibleRows
		const visibleIds = visible.map(r => r.id)

		// Both Child 2.1 (from Batch 1) and Child 2.2 (from Batch 2) should be visible under Root 2
		expect(visibleIds).toContain(5)
		expect(visibleIds).toContain(10)
	})

	it('3. Pagination: setCurrentPage triggers missing batch on demand', async () => {
		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			pageSize: 5,
			batchSize: 5,
			batchLoad: 'onDemand',
			expandedByDefault: true
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const start = (pageNumber - 1) * BATCH_SIZE
			const rows = mockNodes.slice(start, start + BATCH_SIZE)
			const res: IDataResult<ICategoryNode> = {
				rowCount: TOTAL_NODES,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Navigating to page 2 triggers Batch 2 on demand
		await provider.setCurrentPage(2)

		expect(requestedPages).toEqual([1, 2])
		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.pageData.length).toBe(5)
	})

	it('4. Filter Invalidation: ingests all batches before applying filter under default policy', async () => {
		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'ingestAll'
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const start = (pageNumber - 1) * BATCH_SIZE
			const rows = mockNodes.slice(start, start + BATCH_SIZE)
			const res: IDataResult<ICategoryNode> = {
				rowCount: TOTAL_NODES,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Filter matching node in Batch 4 (id: 19)
		await provider.setFilter({
			active: true,
			field: { id: 19 },
			operator: EDataFilterOperator.Equal
		}, true)

		await vi.waitFor(() => expect(provider.isFullyLoaded()).toBe(true))

		// All remaining batches (2, 3, 4) should have been loaded
		expect(requestedPages).toEqual([1, 2, 3, 4])
		expect(provider.isFullyLoaded()).toBe(true)
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('[Katlux Providers] Client-side filter applied with partial on-demand tree batches')
		)
		// Matched node 19 and its ancestors (Root 5, Child 5.1) are preserved in tree view
		expect(provider.filteredData.some(r => r.id === 19)).toBe(true)
	})

	it('5. In-flight Deduplication & Telemetry', async () => {
		const batchEvents: IBatchLoadedEvent<any>[] = []
		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand',
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		let requestCount = 0
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			requestCount++
			await new Promise(r => setTimeout(r, 10))
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const start = (pageNumber - 1) * BATCH_SIZE
			const rows = mockNodes.slice(start, start + BATCH_SIZE)
			const res: IDataResult<ICategoryNode> = {
				rowCount: TOTAL_NODES,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(requestCount).toBe(1)
		expect(batchEvents.length).toBe(1)

		// Simultaneous loadBatch(3) calls
		await Promise.all([provider.loadBatch(3), provider.loadBatch(3)])

		expect(requestCount).toBe(2)
		expect(batchEvents.length).toBe(2)
		expect(batchEvents[1].pageNumber).toBe(3)
		expect(provider.getState().loadedBatches).toEqual([1, 3])
	})

	it('6. BUG-064: Concurrent on-demand tree batches resolving out-of-order (4 then 2) preserve all nodes without wiping allData', async () => {
		const createDeferred = <T>() => {
			let resolve!: (val: T) => void
			let reject!: (err: unknown) => void
			const promise = new Promise<T>((res, rej) => {
				resolve = res
				reject = rej
			})
			return { promise, resolve, reject }
		}

		const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult<ICategoryNode>>>>()
		vi.stubGlobal('$fetch', vi.fn().mockImplementation((_url: string, opts: any) => {
			const pageNumber = Number(opts?.query?.pageNumber) || 1
			if (pageNumber === 1) {
				return Promise.resolve({
					rowCount: TOTAL_NODES,
					rows: mockNodes.slice(0, BATCH_SIZE)
				})
			}
			const d = createDeferred<IDataResult<ICategoryNode>>()
			pending.set(pageNumber, d)
			return d.promise
		}))

		const provider = new CAPITreeClientDataProvider<ICategoryNode>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand'
		})

		await provider.refreshData()
		expect(provider.allData.map(n => n.id)).toEqual([1, 2, 3, 4, 5])

		const p2 = provider.loadBatch(2)
		const p4 = provider.loadBatch(4)
		await vi.waitFor(() => {
			expect(pending.has(2)).toBe(true)
			expect(pending.has(4)).toBe(true)
		})
		expect(provider.isBatchLoading).toBe(true)

		// Resolve Batch 4 FIRST, then Batch 2 SECOND
		pending.get(4)!.resolve({ rowCount: TOTAL_NODES, rows: mockNodes.slice(15, 20) })
		await p4
		expect(provider.isBatchLoading).toBe(true)

		pending.get(2)!.resolve({ rowCount: TOTAL_NODES, rows: mockNodes.slice(5, 10) })
		await p2
		expect(provider.isBatchLoading).toBe(false)

		const ids = provider.allData.map(n => n.id)
		expect(ids).toHaveLength(15)
		expect(ids).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 17, 18, 19, 20]))
	})
})
