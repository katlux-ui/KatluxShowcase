import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { EDataFilterOperator } from '../../services/types'
import type { IDataResult, IBatchLoadedEvent } from '../../services/types'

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

	afterEach(() => {
		vi.unstubAllGlobals()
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

		await vi.waitFor(async () => {
			expect(provider.isFullyLoaded()).toBe(true)
			await provider.loadPageData()
			expect(provider.filteredData.length).toBe(1)
		})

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

		await vi.waitFor(async () => {
			expect(provider.isFullyLoaded()).toBe(true)
			await provider.loadPageData()
			expect((provider.pageData[0] as any)?.id).toBe(200)
		})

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

	describe('BUG-064: Concurrent On-Demand Batch Loading', () => {
		const createDeferred = <T>() => {
			let resolve!: (val: T) => void
			let reject!: (err: unknown) => void
			const promise = new Promise<T>((res, rej) => {
				resolve = res
				reject = rej
			})
			return { promise, resolve, reject }
		}

		it('10. Places concurrent Batch 2 and Batch 6 at exact offsets when resolving 2 then 6 via real RequestProvider', async () => {
			const batchSize = 10
			const totalRows = 80
			const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult>>>()

			vi.stubGlobal('$fetch', vi.fn().mockImplementation((_url: string, opts: any) => {
				const pageNumber = Number(opts?.query?.pageNumber) || 1
				if (pageNumber === 1) {
					return Promise.resolve({
						rowCount: totalRows,
						rows: generateRows(1, batchSize)
					})
				}
				const d = createDeferred<IDataResult>()
				pending.set(pageNumber, d)
				return d.promise
			}))

			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: API_URL,
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand'
			})

			await provider.refreshData()
			expect(provider.allData.slice(0, 10).map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])

			// Start Batch 2 and Batch 6 concurrently
			const p2 = provider.loadBatch(2)
			const p6 = provider.loadBatch(6)
			await vi.waitFor(() => {
				expect(pending.has(2)).toBe(true)
				expect(pending.has(6)).toBe(true)
			})
			expect(provider.isBatchLoading).toBe(true)

			// Resolve Batch 2 first while Batch 6 is still in flight
			pending.get(2)!.resolve({ rowCount: totalRows, rows: generateRows(2, batchSize) })
			await p2
			expect(provider.isBatchLoading).toBe(true)

			// Resolve Batch 6 second
			pending.get(6)!.resolve({ rowCount: totalRows, rows: generateRows(6, batchSize) })
			await p6
			expect(provider.isBatchLoading).toBe(false)

			// Batch 1, Batch 2, and Batch 6 are all at their exact virtual offsets
			expect(provider.loadedBatches.has(1)).toBe(true)
			expect(provider.loadedBatches.has(2)).toBe(true)
			expect(provider.loadedBatches.has(6)).toBe(true)
			expect(provider.allData.length).toBe(60)
			expect(provider.allData.slice(0, 10).map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
			expect(provider.allData.slice(10, 20).map(r => r.id)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
			for (let hole = 20; hole < 50; hole++) {
				expect(provider.allData[hole]).toBeUndefined()
			}
			expect(provider.allData.slice(50, 60).map(r => r.id)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
		})

		it('11. Places concurrent Batch 2 and Batch 6 at exact offsets when resolving out-of-order (6 then 2)', async () => {
			const batchSize = 10
			const totalRows = 80
			const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult>>>()

			vi.stubGlobal('$fetch', vi.fn().mockImplementation((_url: string, opts: any) => {
				const pageNumber = Number(opts?.query?.pageNumber) || 1
				if (pageNumber === 1) {
					return Promise.resolve({
						rowCount: totalRows,
						rows: generateRows(1, batchSize)
					})
				}
				const d = createDeferred<IDataResult>()
				pending.set(pageNumber, d)
				return d.promise
			}))

			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: API_URL,
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand'
			})

			await provider.refreshData()

			const p2 = provider.loadBatch(2)
			const p6 = provider.loadBatch(6)
			await vi.waitFor(() => {
				expect(pending.has(2)).toBe(true)
				expect(pending.has(6)).toBe(true)
			})

			// Resolve Batch 6 FIRST while Batch 2 is still in flight
			pending.get(6)!.resolve({ rowCount: totalRows, rows: generateRows(6, batchSize) })
			await p6
			expect(provider.isBatchLoading).toBe(true)
			expect(provider.allData.slice(50, 60).map(r => r.id)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
			expect(provider.allData[10]).toBeUndefined()

			// Resolve Batch 2 SECOND
			pending.get(2)!.resolve({ rowCount: totalRows, rows: generateRows(2, batchSize) })
			await p2
			expect(provider.isBatchLoading).toBe(false)

			// Verify Batch 1, Batch 2, and Batch 6 remain intact at exact offsets
			expect(provider.allData.slice(0, 10).map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
			expect(provider.allData.slice(10, 20).map(r => r.id)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
			expect(provider.allData.slice(50, 60).map(r => r.id)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
		})

		it('12. Guard prevents onDataReceived from wiping allData even when mocked registerRequest triggers callback concurrently', async () => {
			const batchSize = 10
			const totalRows = 80
			const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult>>>()

			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: API_URL,
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand'
			})

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
				const pageNumber = Number(options?.query?.pageNumber) || 1
				if (pageNumber === 1) {
					const res: IDataResult = { rowCount: totalRows, rows: generateRows(1, batchSize) }
					;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, _url)
					return res
				}
				const d = createDeferred<IDataResult>()
				pending.set(pageNumber, d)
				const res = await d.promise
				// Intentionally invoke callback unconditionally to verify _inFlightBatches guard
				;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, _url)
				return res
			})

			await provider.refreshData()

			const p2 = provider.loadBatch(2)
			const p6 = provider.loadBatch(6)
			await vi.waitFor(() => {
				expect(pending.has(2)).toBe(true)
				expect(pending.has(6)).toBe(true)
			})

			pending.get(2)!.resolve({ rowCount: totalRows, rows: generateRows(2, batchSize) })
			await p2
			pending.get(6)!.resolve({ rowCount: totalRows, rows: generateRows(6, batchSize) })
			await p6

			expect(provider.allData.slice(0, 10).map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
			expect(provider.allData.slice(10, 20).map(r => r.id)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
			expect(provider.allData.slice(50, 60).map(r => r.id)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
		})

		it('13. Preserves field encryption invariant and decrypted range resolution across concurrent batches', async () => {
			const batchSize = 5
			const totalRows = 35
			const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult>>>()

			vi.stubGlobal('$fetch', vi.fn().mockImplementation((_url: string, opts: any) => {
				const pageNumber = Number(opts?.query?.pageNumber) || 1
				if (pageNumber === 1) {
					return Promise.resolve({ rowCount: totalRows, rows: generateRows(1, batchSize) })
				}
				const d = createDeferred<IDataResult>()
				pending.set(pageNumber, d)
				return d.promise
			}))

			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: API_URL,
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand',
				encryption: {
					enabled: true,
					key: 'bug064-concurrent-encryption-key!',
					fields: ['title'],
					decryptedCache: true
				}
			})

			await provider.refreshData()

			const p2 = provider.loadBatch(2)
			const p6 = provider.loadBatch(6)
			await vi.waitFor(() => {
				expect(pending.has(2)).toBe(true)
				expect(pending.has(6)).toBe(true)
			})

			// Resolve 6 then 2
			pending.get(6)!.resolve({ rowCount: totalRows, rows: generateRows(6, batchSize) })
			await p6
			pending.get(2)!.resolve({ rowCount: totalRows, rows: generateRows(2, batchSize) })
			await p2

			// allData must hold ciphertext envelopes at exact offsets (5..9 and 25..29)
			expect((provider.allData[0] as any).title.__encrypted).toBe(true)
			expect((provider.allData[5] as any).title.__encrypted).toBe(true)
			expect((provider.allData[25] as any).title.__encrypted).toBe(true)

			const batch2Window = await provider.resolveRangeRows(5, 10)
			expect(batch2Window.map(r => r.title)).toEqual(['Item 6', 'Item 7', 'Item 8', 'Item 9', 'Item 10'])
			const batch6Window = await provider.resolveRangeRows(25, 30)
			expect(batch6Window.map(r => r.title)).toEqual(['Item 26', 'Item 27', 'Item 28', 'Item 29', 'Item 30'])
		})

		it('14. Isolates batch failure while allowing concurrent sibling batch to finish cleanly', async () => {
			const batchSize = 10
			const totalRows = 80
			const pending = new Map<number, ReturnType<typeof createDeferred<IDataResult>>>()

			vi.stubGlobal('$fetch', vi.fn().mockImplementation((_url: string, opts: any) => {
				const pageNumber = Number(opts?.query?.pageNumber) || 1
				if (pageNumber === 1) {
					return Promise.resolve({ rowCount: totalRows, rows: generateRows(1, batchSize) })
				}
				const d = createDeferred<IDataResult>()
				pending.set(pageNumber, d)
				return d.promise
			}))

			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: API_URL,
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand'
			})

			await provider.refreshData()

			const p2 = provider.loadBatch(2).catch(err => err)
			const p6 = provider.loadBatch(6)
			await vi.waitFor(() => {
				expect(pending.has(2)).toBe(true)
				expect(pending.has(6)).toBe(true)
			})

			pending.get(2)!.reject(new Error('Network timeout on batch 2'))
			const err2 = await p2
			expect(err2).toBeInstanceOf(Error)
			expect(provider.isBatchLoading).toBe(true)
			expect(provider.loadedBatches.has(2)).toBe(false)

			pending.get(6)!.resolve({ rowCount: totalRows, rows: generateRows(6, batchSize) })
			await p6
			expect(provider.isBatchLoading).toBe(false)
			expect(provider.loadedBatches.has(6)).toBe(true)
			expect(provider.allData.slice(0, 10).map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
			expect(provider.allData.slice(50, 60).map(r => r.id)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
		})
	})
})
