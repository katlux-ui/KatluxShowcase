import { describe, it, expect, vi } from 'vitest'
import { ref, watch, nextTick } from 'vue'
import { extractProviderItems, useChartData } from '#block-charts/composables/useChartData'
import { CFlatServerDataProvider, CTreeServerDataProvider, CAPIFlatClientDataProvider, CFlatClientDataProvider } from '@katlux/providers'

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

		const mockProvider: any = {
			allData: allItems,
			filteredData: allItems,
			pageData: pageItems,
			pageSize: 10,
			subscribe: (_cb: () => void) => {
				return () => {}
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

	describe('stale filter race condition, debounce, loading/error states, and tree server data', () => {
		it('ignores late-arriving unfiltered fetchAll results when a filter becomes active on CFlatServerDataProvider', async () => {
			let resolveUnfiltered!: (val: any) => void
			let resolveFiltered!: (val: any) => void
			const unfilteredRows = [
				{ id: 1, label: 'A', value: 10 },
				{ id: 2, label: 'B', value: 20 },
				{ id: 3, label: 'C', value: 30 }
			]
			const filteredRows = [{ id: 2, label: 'B', value: 20 }]

			const provider = new CFlatServerDataProvider({ pageSize: 1, filterDebounce: 0 })
			provider.pageDataHandler = vi.fn((_page: number, pageSize: number, filter: any) => {
				if (pageSize !== 0) {
					return { rows: filter ? filteredRows : [unfilteredRows[0]], rowCount: filter ? 1 : 3 }
				}
				if (!filter) {
					return new Promise<any>(resolve => { resolveUnfiltered = resolve })
				}
				return new Promise<any>(resolve => { resolveFiltered = resolve })
			})

			const { items, loading } = useChartData(provider)
			expect(loading.value).toBe(true)

			// Apply an immediate filter before the initial unfiltered fetchAll resolves
			await provider.setFilter({ active: true, field: { label: 'B' }, operator: 'eq' as any }, true)

			// Filtered request resolves first
			resolveFiltered({ rows: filteredRows, rowCount: 1 })
			await Promise.resolve()
			await Promise.resolve()
			expect(items.value).toEqual(filteredRows)

			// Late-arriving unfiltered request resolves afterwards — must NOT overwrite filtered data
			resolveUnfiltered({ rows: unfilteredRows, rowCount: 3 })
			await Promise.resolve()
			await Promise.resolve()
			expect(items.value).toEqual(filteredRows)
			expect(provider.allData).toEqual(filteredRows)
		})

		it('coordinates with provider debounce and aborts stale in-flight fetchAll requests', async () => {
			vi.useFakeTimers()
			try {
				const signals: (AbortSignal | undefined)[] = []
				const provider = new CFlatServerDataProvider({ pageSize: 1, filterDebounce: 200 })
				provider.pageDataHandler = vi.fn(async (_page: number, pageSize: number, filter: any, _sort: any, opts?: any) => {
					if (pageSize === 0) {
						signals.push(opts?.signal)
						return {
							rows: filter ? [{ id: 2, label: 'Filtered' }] : [{ id: 1, label: 'All' }, { id: 2, label: 'Filtered' }],
							rowCount: filter ? 1 : 2
						}
					}
					return { rows: [{ id: 1, label: 'All' }], rowCount: 2 }
				})

				const { items } = useChartData(provider)
				// Initial fetchAll triggered once
				expect(signals.length).toBe(1)

				// Rapid debounced filter changes must NOT trigger fetchAll immediately
				provider.setFilter({ active: true, field: { label: 'F' }, operator: 'contains' as any }, false)
				expect(signals[0]?.aborted).toBe(true)
				expect(signals.length).toBe(1)

				provider.setFilter({ active: true, field: { label: 'Filtered' }, operator: 'contains' as any }, false)
				expect(signals.length).toBe(1)

				// Advance timers past debounce — fetchAll should fire once for the settled filter
				await vi.advanceTimersByTimeAsync(250)
				expect(signals.length).toBe(2)
				expect(items.value).toEqual([{ id: 2, label: 'Filtered' }])
			} finally {
				vi.useRealTimers()
			}
		})

		it('exposes loading and error states when fetchAll fails instead of swallowing errors', async () => {
			let rejectFetch!: (err: Error) => void
			let shouldFail = true
			const mockProvider: any = {
				pageData: [],
				_allData: [],
				loading: false,
				initialLoad: false,
				subscribe: vi.fn().mockReturnValue(() => {}),
				fetchAll: vi.fn().mockImplementation(() => {
					if (shouldFail) {
						return new Promise((_resolve, reject) => { rejectFetch = reject })
					}
					mockProvider._allData = [{ id: 1, metric: 42 }]
					return Promise.resolve(mockProvider._allData)
				})
			}

			const { items, loading, error, reload } = useChartData(mockProvider)
			expect(loading.value).toBe(true)
			expect(error.value).toBeNull()

			rejectFetch(new Error('Network timeout'))
			await Promise.resolve()
			await Promise.resolve()

			expect(loading.value).toBe(false)
			expect(error.value).toBe('Network timeout')

			// Subsequent reload succeeds and clears error
			shouldFail = false
			await reload()
			expect(loading.value).toBe(false)
			expect(error.value).toBeNull()
			expect(items.value).toEqual([{ id: 1, metric: 42 }])
		})

		it('displays full unpaginated dataset from CTreeServerDataProvider instead of only page 1', async () => {
			const page1Rows = [{ id: 1, parentId: null, name: 'Root 1', value: 10 }]
			const allRows = [
				{ id: 1, parentId: null, name: 'Root 1', value: 10 },
				{ id: 2, parentId: 1, name: 'Child 1', value: 20 },
				{ id: 3, parentId: null, name: 'Root 2', value: 30 }
			]
			const provider = new CTreeServerDataProvider({ pageSize: 1 })
			await provider.setPageDataHandler(async (_page: number, pageSize: number) => ({
				rows: pageSize === 0 ? allRows : page1Rows,
				rowCount: allRows.length
			}))

			const { items, loading } = useChartData(provider)
			await Promise.resolve()
			await Promise.resolve()

			expect(loading.value).toBe(false)
			expect(items.value).toEqual(allRows)
			expect(provider.pageData).toEqual(page1Rows)
		})

		it('keeps full dataset on CTreeServerDataProvider page navigation and re-fetches on refresh(true)', async () => {
			let version = 1
			let fetchAllCalls = 0
			const provider = new CTreeServerDataProvider({ pageSize: 1 })
			await provider.setPageDataHandler(async (page: number, pageSize: number) => {
				if (pageSize === 0) {
					fetchAllCalls++
					return {
						rows: [
							{ id: 1, parentId: null, name: `Root 1 v${version}`, value: 10 * version },
							{ id: 2, parentId: null, name: `Root 2 v${version}`, value: 20 * version }
						],
						rowCount: 2
					}
				}
				return {
					rows: [{ id: page, parentId: null, name: `Root ${page} v${version}`, value: page * 10 * version }],
					rowCount: 2
				}
			})

			const { items } = useChartData(provider)
			await Promise.resolve()
			await Promise.resolve()
			expect(fetchAllCalls).toBe(1)
			expect(items.value.length).toBe(2)

			// Navigating pages must keep the full unpaginated dataset without re-fetching
			await provider.setCurrentPage(2)
			await Promise.resolve()
			await Promise.resolve()
			expect(fetchAllCalls).toBe(1)
			expect(items.value.length).toBe(2)
			expect(provider.pageData).toHaveLength(1)

			// refresh(true) invalidates unpaginated cache -> live chart must re-fetch updated full dataset
			version = 2
			await provider.refresh(true)
			await Promise.resolve()
			await Promise.resolve()
			expect(fetchAllCalls).toBe(2)
			expect(items.value).toEqual([
				{ id: 1, parentId: null, name: 'Root 1 v2', value: 20 },
				{ id: 2, parentId: null, name: 'Root 2 v2', value: 40 }
			])
		})

		it('returns pageData instead of pre-populated unpaginatedData when fetchAll is false on a shared server provider', async () => {
			const page1Rows = [{ id: 1, label: 'A', value: 10 }]
			const allRows = [
				{ id: 1, label: 'A', value: 10 },
				{ id: 2, label: 'B', value: 20 }
			]
			const provider = new CFlatServerDataProvider({ pageSize: 1 })
			await provider.setPageDataHandler(async (_page: number, pageSize: number) => ({
				rows: pageSize === 0 ? allRows : page1Rows,
				rowCount: allRows.length
			}))

			await provider.fetchAll()
			expect(provider.unpaginatedData).toEqual(allRows)

			expect(extractProviderItems(provider, { fetchAll: false })).toEqual(page1Rows)
			const { items } = useChartData(provider, { fetchAll: false })
			expect(items.value).toEqual(page1Rows)
		})
	})

	describe('streaming chunk reactivity with shallowRef', () => {
		it('updates items and triggers watchers across CAPIFlatClientDataProvider streaming chunks (5 -> 20 rows)', async () => {
			const totalRows = 20
			const batchSize = 5
			const allRows = Array.from({ length: totalRows }, (_, i) => ({
				id: i + 1,
				date: i + 1,
				series: 'Stream',
				value: (i + 1) * 10
			}))

			const provider = new CAPIFlatClientDataProvider<{ id: number; date: number; series: string; value: number }>({
				apiUrl: '/api/stream-metrics',
				batchSize,
				pageSize: -1
			})

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
				const pageNumber = Number(options?.query?.pageNumber) || 1
				const size = Number(options?.query?.pageSize) || batchSize
				const start = (pageNumber - 1) * size
				const rows = allRows.slice(start, start + size)
				const res = { rowCount: totalRows, rows }
				;(provider.requestProvider as any).invokeDataReceivedCallback(res)
				return res
			})

			const { items } = useChartData(provider)
			const observedLengths: number[] = []
			watch(items, (next) => {
				observedLengths.push(next.length)
			}, { flush: 'sync' })

			await provider.refreshData()

			expect(items.value.length).toBe(20)
			expect(observedLengths).toEqual([5, 10, 15, 20])
		})

		it('updates items reactively across CFlatClientDataProvider batched ingestion', async () => {
			const totalRows = 20
			const allRows = Array.from({ length: totalRows }, (_, i) => ({
				id: i + 1,
				date: i + 1,
				value: i * 5
			}))

			const provider = new CFlatClientDataProvider<{ id: number; date: number; value: number }>({
				batchSize: 5,
				pageSize: -1
			})

			const { items } = useChartData(provider)
			const observedLengths: number[] = []
			watch(items, (next) => {
				observedLengths.push(next.length)
			}, { flush: 'sync' })

			await provider.setData(allRows)

			expect(items.value.length).toBe(20)
			expect(observedLengths).toEqual([5, 10, 15, 20])
		})

		it('triggers shallowRef updates even when a provider mutates its backing array in-place and notifies', async () => {
			const backingArray: Array<{ id: number; value: number }> = Array.from({ length: 5 }, (_, i) => ({
				id: i + 1,
				value: i + 1
			}))
			let listener: (() => void) | null = null

			const mockStreamingProvider: any = {
				allData: backingArray,
				loading: false,
				initialLoad: false,
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				}
			}

			const { items } = useChartData(mockStreamingProvider)
			const observedLengths: number[] = [items.value.length]
			watch(items, (next) => {
				observedLengths.push(next.length)
			}, { flush: 'sync' })

			// Simulate streaming chunks mutating the exact same array reference in-place
			for (let chunkStart = 5; chunkStart < 20; chunkStart += 5) {
				for (let i = chunkStart; i < chunkStart + 5; i++) {
					backingArray.push({ id: i + 1, value: i + 1 })
				}
				listener?.()
			}

			expect(items.value.length).toBe(20)
			expect(observedLengths).toEqual([5, 10, 15, 20])

			// Non-data notification (e.g. loading flag toggle) should not spuriously re-trigger items watcher
			mockStreamingProvider.loading = true
			listener?.()
			await nextTick()
			expect(observedLengths).toEqual([5, 10, 15, 20])
		})
	})

	describe('TASK-164: sparse buffer gap safety', () => {
		it('strips undefined/null sparse holes from extractProviderItems so charts do not throw', () => {
			const sparse: Array<{ id: number; value: number }> = new Array(25)
			sparse[0] = { id: 1, value: 10 }
			sparse[1] = { id: 2, value: 20 }
			sparse[20] = { id: 21, value: 210 }
			;(sparse as any)[21] = null

			const mockProvider: any = {
				allData: sparse,
				filteredData: sparse,
				_rowMap: sparse
			}

			const extracted = extractProviderItems<{ id: number; value: number }>(mockProvider)
			expect(extracted).toEqual([
				{ id: 1, value: 10 },
				{ id: 2, value: 20 },
				{ id: 21, value: 210 }
			])
			// Accessing properties on every extracted item must never throw
			expect(extracted.map(item => item.value)).toEqual([10, 20, 210])
		})

		it('updates useChartData items cleanly when sparse gaps are filled in later batches', () => {
			const sparse: Array<{ id: number; value: number }> = new Array(20)
			sparse[0] = { id: 1, value: 10 }
			sparse[19] = { id: 20, value: 200 }

			let listener: (() => void) | null = null
			const mockProvider: any = {
				allData: sparse,
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				}
			}

			const { items } = useChartData<{ id: number; value: number }>(mockProvider)
			expect(items.value.map(i => i.id)).toEqual([1, 20])

			// Fill middle gap without changing array length
			sparse[10] = { id: 11, value: 110 }
			listener?.()
			expect(items.value.map(i => i.id)).toEqual([1, 11, 20])
		})
	})

	describe('reactive fetchAll option and onError callback', () => {
		it('reacts to Ref<boolean> fetchAll toggling from false to true and cancels in-flight fetchAll on true to false', async () => {
			const signals: AbortSignal[] = []
			let resolveSecond!: (rows: any[]) => void
			const allDataset = [{ id: 1, value: 10 }, { id: 2, value: 20 }]
			const pageDataset = [{ id: 1, value: 10 }]
			let listener: (() => void) | null = null

			const mockProvider: any = {
				pageData: pageDataset,
				_allData: [],
				loading: false,
				initialLoad: false,
				subscribe: (cb: () => void) => {
					listener = cb
					return () => { listener = null }
				},
				fetchAll: vi.fn().mockImplementation((opts?: { signal?: AbortSignal }) => {
					if (opts?.signal) signals.push(opts.signal)
					if (signals.length === 1) {
						mockProvider._allData = allDataset
						listener?.()
						return Promise.resolve(allDataset)
					}
					return new Promise((resolve, reject) => {
						resolveSecond = resolve
						opts?.signal?.addEventListener('abort', () => {
							reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
						})
					})
				})
			}

			const fetchAllRef = ref(false)
			const { items, loading, error } = useChartData(mockProvider, { fetchAll: fetchAllRef })
			expect(mockProvider.fetchAll).not.toHaveBeenCalled()
			expect(items.value).toEqual(pageDataset)

			// Enable fetchAll -> triggers fetchAll immediately
			fetchAllRef.value = true
			await nextTick()
			await Promise.resolve()
			expect(mockProvider.fetchAll).toHaveBeenCalledTimes(1)
			expect(items.value).toEqual(allDataset)

			// Trigger a second in-flight fetchAll via filter change, then disable fetchAll mid-flight
			mockProvider.filter = { status: 'open' }
			listener?.()
			expect(mockProvider.fetchAll).toHaveBeenCalledTimes(2)
			expect(loading.value).toBe(true)

			fetchAllRef.value = false
			await nextTick()
			await Promise.resolve()

			expect(signals[1]?.aborted).toBe(true)
			expect(loading.value).toBe(false)
			expect(error.value).toBeNull()
			// Resolving late promise after abort must remain ignored
			resolveSecond([{ id: 99, value: 999 }])
			await Promise.resolve()
			expect(items.value).toEqual(allDataset)
		})

		it('supports getter () => boolean for fetchAll and invokes onError on error/recovery transitions', async () => {
			let shouldFail = true
			const onError = vi.fn()
			const mockProvider: any = {
				pageData: [{ id: 1, value: 10 }],
				_allData: [],
				loading: false,
				initialLoad: false,
				subscribe: () => () => {},
				fetchAll: vi.fn().mockImplementation(async () => {
					if (shouldFail) throw new Error('Backend unavailable')
					mockProvider._allData = [{ id: 1, value: 10 }, { id: 2, value: 20 }]
					return mockProvider._allData
				})
			}

			const enabled = ref(false)
			const { reload, error } = useChartData(mockProvider, {
				fetchAll: () => enabled.value,
				onError
			})

			// Initially fetchAll=false and no error -> onError not called spuriously with null
			expect(onError).not.toHaveBeenCalled()

			enabled.value = true
			await nextTick()
			await Promise.resolve()
			await Promise.resolve()

			expect(error.value).toBe('Backend unavailable')
			expect(onError).toHaveBeenCalledWith('Backend unavailable')

			shouldFail = false
			await reload()
			expect(error.value).toBeNull()
			expect(onError).toHaveBeenLastCalledWith(null)
		})

		it('invokes onError immediately when provider already has an initial error', () => {
			const onError = vi.fn()
			const mockProvider: any = {
				pageData: [],
				error: 'Initial provider failure'
			}

			const { error } = useChartData(mockProvider, { fetchAll: false, onError })
			expect(error.value).toBe('Initial provider failure')
			expect(onError).toHaveBeenCalledTimes(1)
			expect(onError).toHaveBeenCalledWith('Initial provider failure')
		})
	})
})
