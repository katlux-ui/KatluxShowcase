import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPIFlatClientDataProvider } from './CAPIFlatClientDataProvider'
import { EDataFilterOperator } from '../types'
import type { IDataResult, IBatchLoadedEvent } from '../types'

describe('CAPIFlatClientDataProvider On-Demand Batch Loading Suite (TASK-055)', () => {
	const API_URL = '/api/records'
	const TOTAL_ROWS = 200
	const BATCH_SIZE = 50

	const generateRows = (pageNumber: number, pageSize: number) => {
		const start = (pageNumber - 1) * pageSize
		return Array.from({ length: pageSize }, (_, i) => ({
			id: start + i + 1,
			title: `Item ${start + i + 1}`,
			category: (start + i + 1) % 2 === 0 ? 'even' : 'odd'
		}))
	}

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('1. Configuration & Initial Fetch: only requests pageNumber: 1 initially when batchLoad is onDemand', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: BATCH_SIZE,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const pageSize = Number(options?.query?.pageSize) || BATCH_SIZE
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, pageSize)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory.length).toBe(1)
		expect(queryHistory[0]).toEqual({ pageNumber: 1, pageSize: 50 })
		expect(provider.rowCount).toBe(TOTAL_ROWS)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.size).toBe(1)
		expect(provider.isBatchLoaded(1)).toBe(true)
		expect(provider.isBatchLoaded(2)).toBe(false)
		expect(provider.hasMissingBatches()).toBe(true)
		expect(provider.isFullyLoaded()).toBe(false)
		expect(provider.batchProgress).toEqual({
			loaded: 50,
			total: TOTAL_ROWS,
			percent: 25
		})
	})

	it('2. Viewport & Pagination: navigating to page 4 triggers request for batch 2 on demand when pageSize is 25 and batchSize is 50', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string; category: string }>({
			apiUrl: API_URL,
			pageSize: 25,
			batchSize: 50,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const pageSize = Number(options?.query?.pageSize) || 50
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, pageSize)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(queryHistory.length).toBe(1)
		expect(provider.loadedBatches.has(1)).toBe(true)

		// Page 4 with pageSize 25 covers indices [75, 100].
		// Math.floor(75 / 50) + 1 = 2 -> Batch 2
		await provider.setCurrentPage(4)

		expect(queryHistory.length).toBe(2)
		expect(queryHistory[1]).toEqual({ pageNumber: 2, pageSize: 50 })
		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.loadedBatches.size).toBe(2)

		// Page 4 items should be items 76..100
		expect(provider.pageData.length).toBe(25)
		expect((provider.pageData[0] as any).id).toBe(76)
		expect((provider.pageData[24] as any).id).toBe(100)
	})

	it('3. Sparse Buffer Management: jumping directly to page 4 requests batch 4 directly without batches 2..3', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string; category: string }>({
			apiUrl: API_URL,
			pageSize: 50,
			batchSize: 50,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const pageSize = Number(options?.query?.pageSize) || 50
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, pageSize)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(queryHistory.length).toBe(1)
		expect(queryHistory[0]).toEqual({ pageNumber: 1, pageSize: 50 })

		// Jump directly to page 4 (items 151..200 at indices 150..199)
		await provider.setCurrentPage(4)

		expect(queryHistory.length).toBe(2)
		expect(queryHistory[1]).toEqual({ pageNumber: 4, pageSize: 50 })
		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.has(2)).toBe(false)
		expect(provider.loadedBatches.has(3)).toBe(false)
		expect(provider.loadedBatches.has(4)).toBe(true)

		// Verify pageData matches page 4
		expect(provider.pageData.length).toBe(50)
		expect((provider.pageData[0] as any).id).toBe(151)
		expect((provider.pageData[49] as any).id).toBe(200)

		// Now navigate to page 2 (items 51..100 at indices 50..99)
		await provider.setCurrentPage(2)
		expect(queryHistory.length).toBe(3)
		expect(queryHistory[2]).toEqual({ pageNumber: 2, pageSize: 50 })
		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.pageData.length).toBe(50)
		expect((provider.pageData[0] as any).id).toBe(51)
		expect((provider.pageData[49] as any).id).toBe(100)
	})

	it('4. Virtual Scrolling: ensureRangeLoaded / loadRange lazily fetches missing batches', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand'
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Virtual viewport shifts to offset range [100, 150) -> batch 3
		await provider.ensureRangeLoaded(100, 150)
		expect(requestedPages).toEqual([1, 3])
		expect(provider.loadedBatches.has(3)).toBe(true)

		// Calling again for the same range should NOT make another request
		await provider.loadRange(100, 150)
		expect(requestedPages).toEqual([1, 3])

		// Virtual viewport spans across batch 2 and batch 4: [60, 180)
		await provider.ensureRangeLoaded(60, 180)
		expect(provider.loadedBatches.has(2)).toBe(true)
		expect(provider.loadedBatches.has(3)).toBe(true)
		expect(provider.loadedBatches.has(4)).toBe(true)
		expect(provider.isFullyLoaded()).toBe(true)
	})

	it('5. In-flight request deduplication prevents redundant simultaneous fetches', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand'
		})

		let requestCount = 0
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			requestCount++
			await new Promise(r => setTimeout(r, 10))
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(requestCount).toBe(1)

		// Trigger batch 3 twice simultaneously
		const [p1, p2] = await Promise.all([
			provider.loadBatch(3),
			provider.loadBatch(3)
		])

		// Only 1 additional request should be made
		expect(requestCount).toBe(2)
		expect(provider.loadedBatches.has(3)).toBe(true)
	})

	it('6. Filter Invalidation Strategy: ingests all batches before applying client-side filter under default policy', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string; category: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'ingestAll'
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Apply client-side filter that matches records in batch 3 (e.g. id = 120)
		await provider.setFilter({
			active: true,
			field: { id: 120 },
			operator: EDataFilterOperator.Equal
		}, true)

		// All remaining batches (2, 3, 4) should have been ingested
		expect(requestedPages).toEqual([1, 2, 3, 4])
		expect(provider.isFullyLoaded()).toBe(true)
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('[Katlux Providers] Client-side filter applied with partial on-demand batches')
		)

		// Filter matches record 120
		expect(provider.filteredData.length).toBe(1)
		expect((provider.filteredData[0] as any).id).toBe(120)
	})

	it('7. Sort Invalidation Strategy: ingests all batches before applying client-side sort', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'ingestAll'
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Apply sort by id descending
		await provider.setSortList([{ field: 'id', direction: 'desc' }], true)

		expect(requestedPages).toEqual([1, 2, 3, 4])
		expect(provider.isFullyLoaded()).toBe(true)
		expect((provider.pageData[0] as any).id).toBe(200)
	})

	it('8. Filter Invalidation Strategy: respects warnOnly policy without fetching remaining batches', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'warnOnly'
		})

		const requestedPages: number[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			requestedPages.push(pageNumber)
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		await provider.refreshData()
		expect(requestedPages).toEqual([1])

		// Apply filter under warnOnly policy
		await provider.setFilter({
			active: true,
			field: { id: 10 },
			operator: EDataFilterOperator.Equal
		}, true)

		// Under warnOnly, no new batch requests should be made
		expect(requestedPages).toEqual([1])
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('[Katlux Providers] Client-side filter applied while on-demand batches are partially loaded')
		)
		expect(provider.filteredData.length).toBe(1)
		expect((provider.filteredData[0] as any).id).toBe(10)
	})

	it('9. Telemetry & State: emits onBatchLoaded and preserves loadedBatches in getState', async () => {
		const batchEvents: IBatchLoadedEvent<any>[] = []
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 50,
			batchLoad: 'onDemand',
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const res: IDataResult = {
				rowCount: TOTAL_ROWS,
				rows: generateRows(pageNumber, 50)
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()
		expect(batchEvents.length).toBe(1)
		expect(batchEvents[0].pageNumber).toBe(1)

		await provider.loadBatch(2)
		expect(batchEvents.length).toBe(2)
		expect(batchEvents[1].pageNumber).toBe(2)

		const state = provider.getState()
		expect(state.loadedBatches).toEqual([1, 2])
		expect(state.batchProgress?.loaded).toBe(100)
		expect(state.batchProgress?.percent).toBe(50)

		// Calling refreshData clears batch registry and re-fetches Batch 1
		await provider.refreshData()
		expect(provider.loadedBatches.size).toBe(1)
		expect(provider.loadedBatches.has(1)).toBe(true)
		expect(provider.loadedBatches.has(2)).toBe(false)
	})
})
