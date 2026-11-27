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

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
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

		let requestCount = 0
		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
			requestCount++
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
		let provider!: CAPIFlatClientDataProvider<{ id: number; value: number }>
		provider = new CAPIFlatClientDataProvider<{ id: number; value: number }>({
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
})
