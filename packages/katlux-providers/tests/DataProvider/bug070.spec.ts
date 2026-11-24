import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { EDataFilterOperator } from '../../services/types'

describe('BUG-070: Data Providers active filter streaming & fetchAll isolation', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('continues background batch streaming when an active filter reduces rowCount below batch 1 size and updates filteredData reactively', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; category: string }>({
			batchSize: 5,
			pageSize: 5,
			batchLoad: 'initially'
		})

		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { category: 'target' }
		})

		const batch1 = [
			{ id: 1, category: 'target' },
			{ id: 2, category: 'other' },
			{ id: 3, category: 'other' },
			{ id: 4, category: 'other' },
			{ id: 5, category: 'other' }
		]
		const batch2 = [
			{ id: 6, category: 'target' },
			{ id: 7, category: 'target' },
			{ id: 8, category: 'other' },
			{ id: 9, category: 'other' },
			{ id: 10, category: 'other' }
		]

		const rowCountsDuringStream: number[] = []
		const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
			rowCountsDuringStream.push(provider.rowCount)
			const parsed = new URL(url, 'http://localhost')
			const page = Number(parsed.searchParams.get('pageNumber') ?? '1')
			const rows = page === 1 ? batch1 : batch2
			return new Response(JSON.stringify({ rows, rowCount: 10 }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		})
		vi.stubGlobal('fetch', fetchSpy)

		await provider.setAPIUrl('/api/test')

		// Before batch 2 was fetched, batch 1 filtering set rowCount to 1 (< batchSize 5)
		expect(rowCountsDuringStream).toEqual([0, 1])
		expect(fetchSpy).toHaveBeenCalledTimes(2)
		expect(provider.allData.length).toBe(10)
		expect(provider.filteredData.map(r => r.id)).toEqual([1, 6, 7])
		expect(provider.rowCount).toBe(3)
		expect(provider.batchProgress).toEqual({
			loaded: 10,
			total: 10,
			percent: 100
		})
	})

	it('loadMore() in onDemand mode fetches next batch even when active filter reduces rowCount to 0', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; category: string }>({
			batchSize: 5,
			pageSize: 5,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'warnOnly'
		})

		const batch1 = [
			{ id: 1, category: 'other' },
			{ id: 2, category: 'other' },
			{ id: 3, category: 'other' },
			{ id: 4, category: 'other' },
			{ id: 5, category: 'other' }
		]
		const batch2 = [
			{ id: 6, category: 'target' },
			{ id: 7, category: 'other' },
			{ id: 8, category: 'other' },
			{ id: 9, category: 'other' },
			{ id: 10, category: 'other' }
		]

		const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
			const parsed = new URL(url, 'http://localhost')
			const page = Number(parsed.searchParams.get('pageNumber') ?? '1')
			const rows = page === 1 ? batch1 : batch2
			return new Response(JSON.stringify({ rows, rowCount: 10 }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		})
		vi.stubGlobal('fetch', fetchSpy)

		await provider.setAPIUrl('/api/test')
		expect(provider.allData.length).toBe(5)

		// Apply active filter matching 0 rows in batch 1 (rowCount = 0 < allData.length = 5)
		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { category: 'target' }
		}, true)
		expect(provider.rowCount).toBe(0)
		expect(provider.hasMore).toBe(true)

		await provider.loadBatch(2)

		// loadBatch(2) fetches batch 2 even when active filter reduced rowCount to 0
		expect(fetchSpy).toHaveBeenCalledTimes(2)
		expect(provider.allData.length).toBe(10)
		expect(provider.filteredData.map(r => r.id)).toEqual([6])
		expect(provider.rowCount).toBe(1)
	})

	it('loadMore() in standard mode fetches next page when active filter reduces rowCount below allData.length', async () => {
		const provider = new CAPIFlatClientDataProvider<{ id: number; category: string }>({
			pageSize: 5,
			batchSize: 0
		})

		const page1 = [
			{ id: 1, category: 'target' },
			{ id: 2, category: 'other' },
			{ id: 3, category: 'other' },
			{ id: 4, category: 'other' },
			{ id: 5, category: 'other' }
		]
		const page2 = [
			{ id: 6, category: 'target' },
			{ id: 7, category: 'other' },
			{ id: 8, category: 'other' },
			{ id: 9, category: 'other' },
			{ id: 10, category: 'other' }
		]

		const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
			const parsed = new URL(url, 'http://localhost')
			const page = Number(parsed.searchParams.get('pageNumber') ?? '1')
			const rows = page === 1 ? page1 : page2
			return new Response(JSON.stringify({ rows, rowCount: 10 }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		})
		vi.stubGlobal('fetch', fetchSpy)

		await provider.setAPIUrl('/api/test')
		expect(provider.allData.length).toBe(5)

		await provider.setFilter({
			active: true,
			operator: EDataFilterOperator.Equal,
			field: { category: 'target' }
		}, true)
		expect(provider.rowCount).toBe(1)
		expect(provider.hasMore).toBe(true)

		await provider.loadMore()

		// loadMore() aliases nextPage() which checks (currentPage * pageSize) < rowCount (5 < 1 is false)
		expect(provider.currentPage).toBe(1)
		expect(fetchSpy).toHaveBeenCalledTimes(1)
		expect(provider.allData.length).toBe(5)
		expect(provider.filteredData.map(r => r.id)).toEqual([1])
		expect(provider.rowCount).toBe(1)
	})

	it('fetchAll() on CAPIFlatServerDataProvider does not overwrite pageData or invalidate an in-flight page request', async () => {
		const provider = new CAPIFlatServerDataProvider<{ id: number; name: string }>({
			pageSize: 2
		})

		const allRows = [
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' },
			{ id: 3, name: 'C' },
			{ id: 4, name: 'D' }
		]
		const page1Rows = [
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' }
		]

		let resolvePage1!: (res: Response) => void
		let page1InFlight = false
		let initDone = false

		const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
			const parsed = new URL(url, 'http://localhost')
			const pageSize = Number(parsed.searchParams.get('pageSize') ?? '2')

			if (!initDone) {
				// Initial load triggered by setAPIUrl()
				return new Response(JSON.stringify({ rows: [], rowCount: 0 }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			}

			if (pageSize === 0) {
				return new Response(JSON.stringify({ rows: allRows, rowCount: 4 }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			}

			page1InFlight = true
			return new Promise<Response>(resolve => {
				resolvePage1 = resolve
			})
		})
		vi.stubGlobal('fetch', fetchSpy)

		await provider.setAPIUrl('/api/items')
		initDone = true

		// Start in-flight paginated table request
		const loadPromise = provider.loadPageData({ page: 1 })
		expect(page1InFlight).toBe(true)

		// Concurrently call fetchAll() for a chart/export — triggers real RequestProvider dataReceivedCallback
		const fetched = await provider.fetchAll()
		expect(fetched).toEqual(allRows)
		// pageData must NOT be overwritten by fetchAll
		expect(provider.pageData).toEqual([])
		expect(provider.rowCount).toBe(0)

		// Now resolve the in-flight page 1 request
		resolvePage1(new Response(JSON.stringify({ rows: page1Rows, rowCount: 4 }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		}))
		await loadPromise

		// The in-flight page 1 request must NOT have been invalidated by fetchAll
		expect(provider.pageData).toEqual(page1Rows)
		expect(provider.rowCount).toBe(4)
	})

	it('newer paginated loadPageData() still discards stale out-of-order page responses', async () => {
		const provider = new CAPIFlatServerDataProvider<{ id: number; name: string }>({
			pageSize: 2
		})

		let resolvePage1!: (res: Response) => void
		let resolvePage2!: (res: Response) => void
		let initDone = false

		const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
			const parsed = new URL(url, 'http://localhost')
			const page = Number(parsed.searchParams.get('pageNumber') ?? '1')

			if (!initDone) {
				return new Response(JSON.stringify({ rows: [], rowCount: 0 }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			}

			return new Promise<Response>(resolve => {
				if (page === 1) resolvePage1 = resolve
				else resolvePage2 = resolve
			})
		})
		vi.stubGlobal('fetch', fetchSpy)

		await provider.setAPIUrl('/api/items')
		initDone = true

		const p1 = provider.loadPageData({ page: 1 })
		const p2 = provider.loadPageData({ page: 2 })

		await vi.waitFor(() => {
			expect(resolvePage1).toBeTypeOf('function')
			expect(resolvePage2).toBeTypeOf('function')
		})

		resolvePage2(new Response(JSON.stringify({ rows: [{ id: 3, name: 'C' }], rowCount: 3 }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		}))
		await p2

		// Stale page 1 resolves after page 2 — must NOT overwrite pageData
		resolvePage1(new Response(JSON.stringify({ rows: [{ id: 1, name: 'A' }], rowCount: 3 }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		}))
		await p1

		expect(provider.pageData).toEqual([{ id: 3, name: 'C' }])
	})
})
