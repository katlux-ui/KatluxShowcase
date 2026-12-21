import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import type { IDataResult } from '#providers/types'

describe('CAPIFlatClientDataProvider Batch Ingestion Suite (TASK-054)', () => {
	const API_URL = '/api/transactions'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('preserves unpaginated request when batchSize is false or undefined (default)', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL
		})

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, _options) => {
			const res: IDataResult = {
				rowCount: 3,
				rows: [
					{ id: 1, title: 'Tx 1' },
					{ id: 2, title: 'Tx 2' },
					{ id: 3, title: 'Tx 3' }
				]
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(registerSpy).toHaveBeenCalledTimes(1)
		expect(registerSpy.mock.calls[0][1]?.query).toBeUndefined()
		expect(provider.allData.length).toBe(3)
		expect(provider.rowCount).toBe(3)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('sequentially queries pageNumber: 1..5 when batchSize is 50 for a 250-row dataset', async () => {
		const totalRows = 250
		const batchSize = 50
		const allMockRows = Array.from({ length: totalRows }, (_, i) => ({
			id: i + 1,
			title: `Transaction #${i + 1}`
		}))

		const batchEvents: any[] = []
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize,
			pageSize: 10,
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const size = Number(options?.query?.pageSize) || batchSize
			const startIndex = (pageNumber - 1) * size
			const rows = allMockRows.slice(startIndex, startIndex + size)
			const res: IDataResult = {
				rowCount: totalRows,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		// Should have queried 5 batches
		expect(queryHistory.length).toBe(5)
		expect(queryHistory).toEqual([
			{ pageNumber: 1, pageSize: 50 },
			{ pageNumber: 2, pageSize: 50 },
			{ pageNumber: 3, pageSize: 50 },
			{ pageNumber: 4, pageSize: 50 },
			{ pageNumber: 5, pageSize: 50 }
		])

		expect(provider.allData.length).toBe(250)
		expect(provider.rowCount).toBe(250)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.batchProgress).toEqual({
			loaded: 250,
			total: 250,
			percent: 100
		})

		// onBatchLoaded emitted for each batch
		expect(batchEvents.length).toBe(5)
		expect(batchEvents[0].pageNumber).toBe(1)
		expect(batchEvents[0].rows.length).toBe(50)
		expect(batchEvents[4].pageNumber).toBe(5)
		expect(batchEvents[4].totalLoaded).toBe(250)
	})

	it('renders Batch 1 immediately before subsequent batches finish', async () => {
		const totalRows = 100
		const batchSize = 50
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize,
			pageSize: 10
		})

		let batch1RenderedWithTenItems = false

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			const pageNumber = options?.query?.pageNumber || 1
			if (pageNumber === 1) {
				const res: IDataResult = {
					rowCount: totalRows,
					rows: Array.from({ length: 50 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}` }))
				}
				;(provider.requestProvider as any).invokeDataReceivedCallback(res)
				return res
			}

			// While batch 2 is in-flight, inspect provider state
			if (provider.allData.length === 50 && provider.pageData.length === 10 && provider.isBatchLoading) {
				batch1RenderedWithTenItems = true
			}

			const res: IDataResult = {
				rowCount: totalRows,
				rows: Array.from({ length: 50 }, (_, i) => ({ id: i + 51, title: `Item ${i + 51}` }))
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(batch1RenderedWithTenItems).toBe(true)
		expect(provider.allData.length).toBe(100)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('aborts background batch streaming when setAPIUrl() changes mid-stream', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: '/api/v1/items',
			batchSize: 50
		})

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
			const pageNumber = options?.query?.pageNumber || 1
			if (pageNumber === 1) {
				const res: IDataResult = {
					rowCount: 300,
					rows: Array.from({ length: 50 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}` }))
				}
				;(provider.requestProvider as any).invokeDataReceivedCallback(res)
				return res
			}

			// Simulate URL switch during batch 2
			if (pageNumber === 2) {
				await provider.setAPIUrl('/api/v2/items')
			}

			const res: IDataResult = {
				rowCount: 300,
				rows: Array.from({ length: 50 }, (_, i) => ({ id: i + 51, title: `Item ${i + 51}` }))
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		// The stale batch loop from v1 should have stopped
		expect(provider.apiUrl).toBe('/api/v2/items')
		expect(provider.isBatchLoading).toBe(false)
	})

	it('stops after Batch 1 when batchLoad is onDemand', async () => {
		const totalRows = 200
		const batchSize = 50
		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize,
			batchLoad: 'onDemand'
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			queryHistory.push(options?.query)
			const res: IDataResult = {
				rowCount: totalRows,
				rows: Array.from({ length: 50 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}` }))
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory.length).toBe(1)
		expect(queryHistory[0]).toEqual({ pageNumber: 1, pageSize: 50 })
		expect(provider.allData.length).toBe(50)
		expect(provider.rowCount).toBe(200)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('produces a new allData array reference on each streaming chunk append and deduplicates duplicate row IDs', async () => {
		const arrayRefsDuringStream: any[] = []
		const provider: CAPIFlatClientDataProvider<{ id: number; value: number }> = new CAPIFlatClientDataProvider<{ id: number; value: number }>({
			apiUrl: API_URL,
			batchSize: 5,
			pageSize: -1,
			onBatchLoaded: () => {
				arrayRefsDuringStream.push(provider.allData)
			}
		})

		const chunks = [
			Array.from({ length: 5 }, (_, i) => ({ id: i + 1, value: (i + 1) * 10 })),
			// Include a duplicate id (5) alongside 5 new rows to verify deduplication during accumulation
			[{ id: 5, value: 999 }, ...Array.from({ length: 5 }, (_, i) => ({ id: i + 6, value: (i + 6) * 10 }))],
			Array.from({ length: 5 }, (_, i) => ({ id: i + 11, value: (i + 11) * 10 })),
			Array.from({ length: 5 }, (_, i) => ({ id: i + 16, value: (i + 16) * 10 }))
		]

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const rows = chunks[pageNumber - 1] ?? []
			const res: IDataResult = { rowCount: 20, rows }
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(provider.allData.length).toBe(20)
		expect(provider.allData.find(r => r.id === 5)?.value).toBe(50)
		// Every chunk append must produce a distinct array identity rather than mutating in place
		const uniqueRefs = new Set(arrayRefsDuringStream)
		expect(uniqueRefs.size).toBe(4)
		expect(arrayRefsDuringStream.map(arr => arr.length)).toEqual([5, 10, 15, 20])
	})

	it('evicts oldest batches during initial streaming when maxCachedBatches is configured and terminates cleanly', async () => {
		const totalRows = 100
		const batchSize = 20
		const allMockRows = Array.from({ length: totalRows }, (_, i) => ({
			id: i + 1,
			title: `Item #${i + 1}`
		}))

		const batchSnapshots: Array<{
			pageNumber: number
			totalLoaded: number
			loadedBatchSize: number
			definedRowCount: number
		}> = []
		const progressHistory: Array<{ loaded: number; total: number; percent: number }> = []

		const provider: CAPIFlatClientDataProvider<{ id: number; title: string }> = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize,
			batchLoad: 'initially',
			maxCachedBatches: 2,
			pageSize: 10,
			onBatchLoaded: (event) => {
				batchSnapshots.push({
					pageNumber: event.pageNumber,
					totalLoaded: event.totalLoaded,
					loadedBatchSize: provider.loadedBatches.size,
					definedRowCount: provider.allData.filter(r => r !== undefined).length
				})
			}
		})

		provider.subscribe(() => {
			if (provider.batchProgress) {
				const last = progressHistory[progressHistory.length - 1]
				if (!last || last.loaded !== provider.batchProgress.loaded || last.percent !== provider.batchProgress.percent) {
					progressHistory.push({ ...provider.batchProgress })
				}
			}
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const size = Number(options?.query?.pageSize) || batchSize
			const startIndex = (pageNumber - 1) * size
			const rows = allMockRows.slice(startIndex, startIndex + size)
			const res: IDataResult = {
				rowCount: totalRows,
				rows
			}
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory).toEqual([
			{ pageNumber: 1, pageSize: 20 },
			{ pageNumber: 2, pageSize: 20 },
			{ pageNumber: 3, pageSize: 20 },
			{ pageNumber: 4, pageSize: 20 },
			{ pageNumber: 5, pageSize: 20 }
		])
		expect(provider.loadedBatches.size).toBe(2)
		expect(Array.from(provider.loadedBatches)).toEqual([4, 5])
		expect(provider.allData.slice(0, 60).every(r => r === undefined)).toBe(true)
		expect(provider.allData.filter(r => r !== undefined).map(r => r.id)).toEqual(
			Array.from({ length: 40 }, (_, i) => i + 61)
		)
		expect(provider.rowCount).toBe(totalRows)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.batchProgress).toEqual({ loaded: 100, total: 100, percent: 100 })

		expect(batchSnapshots.every(s => s.loadedBatchSize <= 2 && s.definedRowCount <= 40)).toBe(true)
		expect(progressHistory.map(p => p.percent)).toEqual([20, 40, 60, 80, 100])
	})

	it('evicts oldest batches with maxCachedBatches: 1 across partial final batch and empty over-reported pages', async () => {
		const rowsPage1 = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, title: `Row ${i + 1}` }))
		const rowsPage2 = Array.from({ length: 20 }, (_, i) => ({ id: i + 21, title: `Row ${i + 21}` }))
		const rowsPage3 = Array.from({ length: 5 }, (_, i) => ({ id: i + 41, title: `Row ${i + 41}` }))

		const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 20,
			batchLoad: 'initially',
			maxCachedBatches: 1,
			pageSize: 10
		})

		const queryHistory: any[] = []
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
			queryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const pageRows = pageNumber === 1 ? rowsPage1 : pageNumber === 2 ? rowsPage2 : rowsPage3
			const res: IDataResult = { rowCount: 45, rows: pageRows }
			;(provider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await provider.refreshData()

		expect(queryHistory).toEqual([
			{ pageNumber: 1, pageSize: 20 },
			{ pageNumber: 2, pageSize: 20 },
			{ pageNumber: 3, pageSize: 20 }
		])
		expect(Array.from(provider.loadedBatches)).toEqual([3])
		expect(provider.allData.slice(0, 40).every(r => r === undefined)).toBe(true)
		expect(provider.allData.filter(r => r !== undefined).map(r => r.id)).toEqual([41, 42, 43, 44, 45])
		expect(provider.batchProgress).toEqual({ loaded: 45, total: 45, percent: 100 })
		expect(provider.isBatchLoading).toBe(false)

		// Also verify empty trailing page when server over-reports rowCount does not evict the last populated batch
		const overReportedProvider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
			apiUrl: API_URL,
			batchSize: 20,
			batchLoad: 'initially',
			maxCachedBatches: 1,
			pageSize: 10
		})

		const overQueryHistory: any[] = []
		vi.spyOn(overReportedProvider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
			overQueryHistory.push(options?.query)
			const pageNumber = Number(options?.query?.pageNumber) || 1
			const pageRows = pageNumber === 1 ? rowsPage1 : pageNumber === 2 ? rowsPage2 : []
			const res: IDataResult = { rowCount: 60, rows: pageRows }
			;(overReportedProvider.requestProvider as any).invokeDataReceivedCallback(res)
			return res
		})

		await overReportedProvider.refreshData()

		expect(overQueryHistory).toEqual([
			{ pageNumber: 1, pageSize: 20 },
			{ pageNumber: 2, pageSize: 20 },
			{ pageNumber: 3, pageSize: 20 }
		])
		expect(Array.from(overReportedProvider.loadedBatches)).toEqual([2])
		expect(overReportedProvider.allData.filter(r => r !== undefined).map(r => r.id)).toEqual(
			rowsPage2.map(r => r.id)
		)
		expect(overReportedProvider.isBatchLoading).toBe(false)
	})
})
