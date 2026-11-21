import { describe, it, expect, vi } from 'vitest'
import { extractProviderItems, useChartData } from './useChartData'

describe('useChartData', () => {
	it('extracts all items from filteredData/allData without truncating to pageData (pageSize 10)', () => {
		const all500Items = Array.from({ length: 500 }, (_, i) => ({ id: i, val: i * 2 }))
		const page10Items = all500Items.slice(0, 10)

		const mockProvider: any = {
			allData: all500Items,
			filteredData: all500Items,
			pageData: page10Items,
			pageSize: 10
		}

		const items = extractProviderItems(mockProvider)
		expect(items.length).toBe(500)
		expect(items).toEqual(all500Items)
		// Crucial: mockProvider.pageSize must NOT be destructively mutated to -1!
		expect(mockProvider.pageSize).toBe(10)
	})

	it('useChartData reactivity tracks full dataset without overwriting provider pageSize', () => {
		const allItems = Array.from({ length: 150 }, (_, i) => ({ id: i, score: i }))
		const pageItems = allItems.slice(0, 10)
		let listener: (() => void) | null = null

		const mockProvider: any = {
			allData: allItems,
			filteredData: allItems,
			pageData: pageItems,
			pageSize: 10,
			subscribe: (cb: () => void) => {
				listener = cb
				return () => { listener = null }
			}
		}

		const { items } = useChartData(mockProvider)
		expect(items.value.length).toBe(150)
		expect(mockProvider.pageSize).toBe(10)
	})

	it('returns empty array when an active filter matches 0 items instead of falling back to allData', () => {
		const allItems = [{ id: 1, name: 'Apple' }, { id: 2, name: 'Banana' }]
		const mockProvider: any = {
			allData: allItems,
			filteredData: [],
			pageData: [],
			filter: { search: 'NonExistent' }
		}

		const items = extractProviderItems(mockProvider)
		expect(items).toEqual([])
		expect(items.length).toBe(0)
	})

	it('subscribes to provider changes in browser environment', () => {
		const subscribeMock = vi.fn().mockReturnValue(() => {})
		const mockProvider: any = {
			allData: [{ id: 1 }],
			subscribe: subscribeMock
		}

		useChartData(mockProvider)
		expect(subscribeMock).toHaveBeenCalledTimes(1)
	})

	it('skips subscription during SSR to prevent memory leaks across requests', () => {
		const originalWindow = globalThis.window
		try {
			// Simulate SSR environment
			delete (globalThis as any).window

			const subscribeMock = vi.fn().mockReturnValue(() => {})
			const mockProvider: any = {
				allData: [{ id: 1 }],
				subscribe: subscribeMock
			}

			const { items } = useChartData(mockProvider)
			expect(items.value).toEqual([{ id: 1 }])
			expect(subscribeMock).not.toHaveBeenCalled()
		} finally {
			;(globalThis as any).window = originalWindow
		}
	})

	describe('BUG-059: server provider full-dataset support in useChartData', () => {
		it('extracts accumulated _allData from server providers when accumulation is active', () => {
			const accumulatedRows = Array.from({ length: 30 }, (_, i) => ({ id: i, score: i * 10 }))
			const currentPageRows = accumulatedRows.slice(20, 30)

			const mockServerProvider: any = {
				_allData: accumulatedRows,
				pageData: currentPageRows,
				pageSize: 10
			}

			const items = extractProviderItems(mockServerProvider)
			expect(items.length).toBe(30)
			expect(items).toEqual(accumulatedRows)
		})

		it('calls provider.fetchAll() when fetchAll option is enabled in useChartData', async () => {
			const allDataset = [
				{ id: 1, metric: 100 },
				{ id: 2, metric: 200 },
				{ id: 3, metric: 300 }
			]
			let listener: (() => void) | null = null

			const mockServerProvider: any = {
				pageData: [{ id: 1, metric: 100 }],
				_allData: [],
				pageSize: 1,
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				},
				fetchAll: vi.fn().mockImplementation(async () => {
					mockServerProvider._allData = allDataset
					listener?.()
					return allDataset
				})
			}

			const { items, reload } = useChartData(mockServerProvider, { fetchAll: true })
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(1)

			// Wait microtask for fetchAll promise to resolve and update items
			await Promise.resolve()
			expect(items.value.length).toBe(3)
			expect(items.value).toEqual(allDataset)

			// Reloading should call fetchAll again when fetchAll: true is configured
			await reload()
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(2)
		})

		it('defaults fetchAll to true for server providers without requiring { fetchAll: true }', async () => {
			const allDataset = [
				{ id: 1, metric: 10 },
				{ id: 2, metric: 20 },
				{ id: 3, metric: 30 }
			]
			let listener: (() => void) | null = null

			const mockServerProvider: any = {
				pageData: [{ id: 1, metric: 10 }],
				_allData: [],
				pageSize: 1,
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				},
				fetchAll: vi.fn().mockImplementation(async () => {
					mockServerProvider._allData = allDataset
					listener?.()
					return allDataset
				})
			}

			const { items } = useChartData(mockServerProvider)
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(1)

			await Promise.resolve()
			expect(items.value).toEqual(allDataset)
		})

		it('does not call fetchAll() when explicitly opted out via { fetchAll: false }', async () => {
			const pageDataset = [{ id: 1, metric: 10 }]
			const mockServerProvider: any = {
				pageData: pageDataset,
				_allData: [],
				pageSize: 1,
				fetchAll: vi.fn().mockResolvedValue([]),
				refresh: vi.fn().mockResolvedValue(undefined)
			}

			const { items, reload } = useChartData(mockServerProvider, { fetchAll: false })
			expect(mockServerProvider.fetchAll).not.toHaveBeenCalled()
			expect(items.value).toEqual(pageDataset)

			await reload()
			expect(mockServerProvider.fetchAll).not.toHaveBeenCalled()
			expect(mockServerProvider.refresh).toHaveBeenCalledTimes(1)
		})

		it('automatically re-fetches via fetchAll() when filter or sortList changes without infinite loops', async () => {
			let listener: (() => void) | null = null
			const mockServerProvider: any = {
				pageData: [{ id: 1, metric: 10 }],
				_allData: [{ id: 1, metric: 10 }, { id: 2, metric: 20 }],
				filter: {},
				sortList: [],
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				},
				fetchAll: vi.fn().mockImplementation(async () => {
					listener?.()
					return mockServerProvider._allData
				})
			}

			useChartData(mockServerProvider)
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(1)
			await Promise.resolve()

			// Unrelated notify() should not re-trigger fetchAll()
			listener?.()
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(1)

			// Changing filter should trigger fetchAll()
			mockServerProvider.filter = { status: 'active' }
			listener?.()
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(2)
			await Promise.resolve()

			// Changing sortList should trigger fetchAll()
			mockServerProvider.sortList = [{ field: 'metric', direction: 'desc' }]
			listener?.()
			expect(mockServerProvider.fetchAll).toHaveBeenCalledTimes(3)
		})
	})
})
