import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { CFlatClientDataProvider, CFlatServerDataProvider, EDataFilterOperator } from '@katlux/providers'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
import { useDataProvider } from '#toolkit/composables/useDataProvider'

describe('useVirtualDataset', () => {
  describe('useVirtualDataset Composable Unit Tests (DEBT-019)', () => {
  	it('returns full pageData and zero spacers when virtualScroll is false', () => {
  		const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const {
  			displayRows,
  			datasetItems,
  			startIndex,
  			endIndex,
  			topSpacerHeight,
  			bottomSpacerHeight,
  			effectiveSelectAllScope
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: false,
  			pageSize: 10
  		})

  		expect(displayRows.value.length).toBe(10)
  		expect(datasetItems.value.length).toBe(10)
  		expect(startIndex.value).toBe(0)
  		expect(endIndex.value).toBe(10)
  		expect(topSpacerHeight.value).toBe(0)
  		expect(bottomSpacerHeight.value).toBe(0)
  		expect(effectiveSelectAllScope.value).toBe('page')
  	})

  	it('activates virtual windowing and computes spacers when virtualScroll is true', () => {
  		const items = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))
  		const dp = new CFlatClientDataProvider({ pageSize: 20 })
  		dp.setData(items)

  		const {
  			displayRows,
  			datasetItems,
  			startIndex,
  			endIndex,
  			topSpacerHeight,
  			bottomSpacerHeight,
  			totalHeight,
  			effectiveSelectAllScope
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400, // 10 visible items
  			buffer: 2
  		})

  		expect(datasetItems.value.length).toBe(1000)
  		expect(effectiveSelectAllScope.value).toBe('dataset')
  		expect(startIndex.value).toBe(0)
  		// 10 visible + 2 buffer below = 12 (or 13 depending on buffer/ceil)
  		expect(displayRows.value.length).toBeGreaterThanOrEqual(10)
  		expect(topSpacerHeight.value).toBe(0)
  		expect(bottomSpacerHeight.value).toBe((1000 - endIndex.value) * 40)
  		expect(totalHeight.value).toBe(1000 * 40)
  	})

  	it('maintains delivered rows cache and loads new pages on scroll', async () => {
  		const items = Array.from({ length: 100 }, (_, i) => ({
  			id: i + 1,
  			name: `User ${i + 1}`,
  			secret: `Plaintext ${i + 1}`
  		}))
  		const dp = new CFlatClientDataProvider({
  			pageSize: 10,
  			encryption: {
  				enabled: true,
  				key: 'test-virtual-dataset-key-32-chars!',
  				fields: ['secret']
  			}
  		})
  		await dp.setData(items)

  		const {
  			displayRows,
  			deliveredRowsCache,
  			onScroll
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400, // 10 items
  			buffer: 2,
  			pageSize: 10
  		})

  		await nextTick()
  		expect(deliveredRowsCache.value.size).toBe(10)
  		expect(displayRows.value[0].secret).toBe('Plaintext 1')

  		// Simulate scroll to index 25 (Page 3)
  		onScroll({
  			target: {
  				scrollTop: 25 * 40,
  				clientHeight: 400,
  				scrollHeight: 100 * 40
  			}
  		} as any)

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 50))
  		await nextTick()

  		// Previous page rows remain cached
  		expect(deliveredRowsCache.value.has(1)).toBe(true)
  		expect(deliveredRowsCache.value.get(1)?.secret).toBe('Plaintext 1')
  		expect(dp.currentPage).toBe(1)
  	})

  	it('guarantees dp.currentPage remains invariant (1) throughout virtual scrolling across pages 1..10 (BUG-049)', async () => {
  		const items = Array.from({ length: 100 }, (_, i) => ({
  			id: i + 1,
  			name: `User ${i + 1}`,
  			secret: `Plaintext ${i + 1}`
  		}))
  		const dp = new CFlatClientDataProvider({
  			pageSize: 10,
  			encryption: {
  				enabled: true,
  				key: 'test-virtual-dataset-key-32-chars!',
  				fields: ['secret']
  			}
  		})
  		await dp.setData(items)
  		const setCurrentPageSpy = vi.spyOn(dp, 'setCurrentPage')

  		const {
  			deliveredRowsCache,
  			onScroll
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400, // 10 items
  			buffer: 2,
  			pageSize: 10
  		})

  		await nextTick()
  		expect(dp.currentPage).toBe(1)
  		expect(deliveredRowsCache.value.has(1)).toBe(true)

  		// Scroll across pages 1 through 10
  		for (let p = 1; p <= 10; p++) {
  			onScroll({
  				target: {
  					scrollTop: (p - 1) * 10 * 40,
  					clientHeight: 400,
  					scrollHeight: 100 * 40
  				}
  			} as any)

  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 25))
  			await nextTick()

  			// dp.currentPage MUST remain invariant throughout the entire scroll!
  			expect(dp.currentPage).toBe(1)
  		}

  		// setCurrentPage must NEVER be called by virtual dataset windowing
  		expect(setCurrentPageSpy).not.toHaveBeenCalled()

  		// Items across visited pages must be lazily decrypted in deliveredRowsCache
  		expect(deliveredRowsCache.value.has(1)).toBe(true)
  		expect(deliveredRowsCache.value.get(1)?.secret).toBe('Plaintext 1')
  		expect(deliveredRowsCache.value.has(95)).toBe(true)
  		expect(deliveredRowsCache.value.get(95)?.secret).toBe('Plaintext 95')
  	})

  	it('invalidates cache and refreshes viewport on sort list update', async () => {
  		const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, score: (i + 1) * 10 }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const {
  			displayRows,
  			setSortList,
  			deliveredRowsCache
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400
  		})

  		await nextTick()
  		expect(displayRows.value[0].id).toBe(1)
  		expect(deliveredRowsCache.value.has(1)).toBe(true)

  		// Sort descending
  		await setSortList([{ field: 'id', direction: 'desc' }], true)
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 50))
  		await nextTick()

  		// First item should now be 50
  		expect(displayRows.value[0].id).toBe(50)
  		expect(deliveredRowsCache.value.has(50)).toBe(true)
  	})

  	it('invalidates cache and updates items on filter update', async () => {
  		const items = [
  			{ id: 1, name: 'Alice' },
  			{ id: 2, name: 'Bob' },
  			{ id: 3, name: 'Charlie' }
  		]
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const {
  			displayRows,
  			datasetItems,
  			setFilter
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400
  		})

  		await nextTick()
  		expect(datasetItems.value.length).toBe(3)

  		// Filter for Bob
  		await setFilter({
  			operator: EDataFilterOperator.Equal,
  			field: { name: 'Bob' },
  			active: true
  		}, true)
  		await nextTick()

  		expect(datasetItems.value.length).toBe(1)
  		expect(displayRows.value[0].name).toBe('Bob')
  	})

  	it('manages dataset-scoped selection and exclusion correctly', () => {
  		const items = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const selectedRows = ref<any[]>([])
  		const selectAll = ref(false)
  		const unselectedRows = ref<any[]>([])

  		const {
  			isRowSelected,
  			toggleRow,
  			handleSelectAll,
  			isAllSelected,
  			isIndeterminate
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			selectedRows,
  			selectAll,
  			unselectedRows
  		})

  		expect(isRowSelected(items[0])).toBe(false)
  		expect(isAllSelected.value).toBe(false)
  		expect(isIndeterminate.value).toBe(false)

  		// Select first row
  		toggleRow(items[0])
  		expect(isRowSelected(items[0])).toBe(true)
  		expect(selectedRows.value.length).toBe(1)
  		expect(isIndeterminate.value).toBe(true)

  		// Toggle select-all
  		handleSelectAll()
  		expect(selectAll.value).toBe(true)
  		expect(isAllSelected.value).toBe(true)
  		expect(isRowSelected(items[5])).toBe(true)

  		// Exclude one row while select-all is true
  		toggleRow(items[5])
  		expect(isRowSelected(items[5])).toBe(false)
  		expect(unselectedRows.value.length).toBe(1)
  		expect(isAllSelected.value).toBe(false)
  		expect(isIndeterminate.value).toBe(true)
  	})

  	it('manages keyboard navigation in virtual mode', () => {
  		const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1 }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const {
  			focusedIndex,
  			handleKeyDown
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400
  		})

  		expect(focusedIndex.value).toBe(-1)

  		const preventDefault = vi.fn()
  		handleKeyDown({ key: 'ArrowDown', preventDefault } as any)
  		expect(preventDefault).toHaveBeenCalled()
  		expect(focusedIndex.value).toBe(0)

  		handleKeyDown({ key: 'ArrowDown', preventDefault } as any)
  		expect(focusedIndex.value).toBe(1)

  		handleKeyDown({ key: 'ArrowUp', preventDefault } as any)
  		expect(focusedIndex.value).toBe(0)

  		handleKeyDown({ key: 'End', preventDefault } as any)
  		expect(focusedIndex.value).toBe(99)

  		handleKeyDown({ key: 'Home', preventDefault } as any)
  		expect(focusedIndex.value).toBe(0)
  	})

  	it('navigates past the first loaded window on CFlatServerDataProvider using rowCount and loads subsequent windows', async () => {
  		const requestedPages: number[] = []
  		const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
  		await dp.setPageDataHandler(async (page, size) => {
  			requestedPages.push(page)
  			const start = (page - 1) * size
  			return {
  				rowCount: 40,
  				rows: Array.from({ length: size }, (_, i) => ({
  					id: start + i + 1,
  					name: `Srv #${start + i + 1}`
  				}))
  			}
  		})

  		const {
  			focusedIndex,
  			handleKeyDown,
  			deliveredRowsCache,
  			displayRows,
  			rowCount
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 200, // 5 visible items -> only page 1 loaded initially
  			buffer: 0,
  			pageSize: 10
  		})

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 30))
  		await nextTick()

  		expect(rowCount.value).toBe(40)
  		expect(deliveredRowsCache.value.size).toBe(10)
  		expect(requestedPages).toEqual([1])

  		const preventDefault = vi.fn()
  		// Move through first window (indices 0..9) and past it to index 10
  		for (let i = 0; i < 11; i++) {
  			handleKeyDown({ key: 'ArrowDown', preventDefault } as any)
  		}
  		expect(focusedIndex.value).toBe(10)

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 40))
  		await nextTick()

  		expect(requestedPages).toContain(2)
  		expect(deliveredRowsCache.value.get(11)?.name).toBe('Srv #11')
  		expect(displayRows.value.some((r: any) => r.id === 11)).toBe(true)

  		// PageDown (pageStep = 5) twice moves past index 20 into window 3
  		handleKeyDown({ key: 'PageDown', preventDefault } as any)
  		handleKeyDown({ key: 'PageDown', preventDefault } as any)
  		expect(focusedIndex.value).toBe(20)

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 40))
  		await nextTick()

  		expect(requestedPages).toContain(3)
  		expect(deliveredRowsCache.value.get(21)?.name).toBe('Srv #21')

  		// End jumps to the final row (index 39) and loads window 4
  		handleKeyDown({ key: 'End', preventDefault } as any)
  		expect(focusedIndex.value).toBe(39)

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 40))
  		await nextTick()

  		expect(requestedPages).toContain(4)
  		expect(deliveredRowsCache.value.get(40)?.name).toBe('Srv #40')

  		// Home returns to index 0
  		handleKeyDown({ key: 'Home', preventDefault } as any)
  		expect(focusedIndex.value).toBe(0)
  	})

  	it('ignores keyboard navigation when server provider has zero rowCount and handles dynamic itemHeight + custom window providers', async () => {
  		const emptyDp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
  		await emptyDp.setPageDataHandler(async () => ({ rowCount: 0, rows: [] }))

  		const emptyVd = useVirtualDataset({
  			dataProvider: emptyDp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 200
  		})
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 20))

  		const emptyPrevent = vi.fn()
  		emptyVd.handleKeyDown({ key: 'ArrowDown', preventDefault: emptyPrevent } as any)
  		emptyVd.handleKeyDown({ key: 'End', preventDefault: emptyPrevent } as any)
  		expect(emptyVd.focusedIndex.value).toBe(-1)
  		expect(emptyPrevent).not.toHaveBeenCalled()

  		// Custom server-like provider without allData (only pageData + rowCount + resolveRangeRows) and dynamic itemHeight
  		const resolvedRanges: Array<[number, number]> = []
  		const customDp: any = {
  			idKey: 'id',
  			pageSize: 10,
  			rowCount: 30,
  			pageData: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, tall: i % 2 === 0 })),
  			resolveRangeRows: async (start: number, end: number) => {
  				resolvedRanges.push([start, end])
  				return Array.from({ length: end - start }, (_, i) => ({
  					id: start + i + 1,
  					tall: (start + i) % 2 === 0
  				}))
  			}
  		}

  		const customVd = useVirtualDataset({
  			dataProvider: customDp,
  			virtualScroll: true,
  			itemHeight: (row: any) => (row?.tall ? 80 : 40),
  			viewportHeight: 400,
  			buffer: 0,
  			pageSize: 10
  		})
  		await nextTick()

  		const preventDefault = vi.fn()
  		for (let i = 0; i < 11; i++) {
  			customVd.handleKeyDown({ key: 'ArrowDown', preventDefault } as any)
  		}
  		expect(customVd.focusedIndex.value).toBe(10)

  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 40))
  		await nextTick()

  		expect(resolvedRanges.some(([s, e]) => s === 10 && e === 20)).toBe(true)
  		expect(customVd.deliveredRowsCache.value.get(11)?.id).toBe(11)
  	})

  	it('reacts dynamically to provider custom event emissions', async () => {
  		const items = [{ id: 1, val: 'initial' }]
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const { datasetItems } = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true
  		})

  		expect(datasetItems.value.length).toBe(1)

  		// Add new items and notify
  		dp.setData([...items, { id: 2, val: 'second' }])
  		await nextTick()

  		expect(datasetItems.value.length).toBe(2)
  	})

  	it('measures dynamic element geometry when containerRef is populated', () => {
  		const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1 }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		dp.setData(items)

  		const {
  			focusedIndex,
  			handleKeyDown,
  			containerRef
  		} = useVirtualDataset({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400
  		})

  		// Mock containerRef DOM with custom clientHeight and row offsetHeight
  		const mockRow = { offsetHeight: 60 }
  		const mockContainer = {
  			clientHeight: 600,
  			scrollTop: 0,
  			querySelector: vi.fn((sel: string) => {
  				if (sel.includes('tr')) return mockRow
  				return null
  			})
  		}
  		containerRef.value = mockContainer as any

  		const preventDefault = vi.fn()
  		handleKeyDown({ key: 'ArrowDown', preventDefault } as any)
  		expect(focusedIndex.value).toBe(0)
  		expect(mockContainer.querySelector).toHaveBeenCalled()
  	})

  	describe('BUG-083: deliveredRowsCache invalidation and version integrity on setData() and mutations', () => {
  		it('immediately updates displayRows when setData() replaces rows sharing identical IDs (sync and after scroll)', async () => {
  			const v1 = Array.from({ length: 50 }, (_, i) => ({
  				id: i + 1,
  				name: `V1 Row ${i + 1}`
  			}))
  			const dp = new CFlatClientDataProvider({ pageSize: 10 })
  			dp.setData(v1)

  			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			// Scroll to page 3 (indices 20..29, IDs 21..30)
  			onScroll({ target: { scrollTop: 20 * 40, clientHeight: 400, scrollHeight: 50 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(displayRows.value[0].id).toBe(21)
  			expect(displayRows.value[0].name).toBe('V1 Row 21')
  			expect(deliveredRowsCache.value.get(21)?.name).toBe('V1 Row 21')

  			// Replace dataset with modified fields for the exact same IDs 1..50
  			const v2 = Array.from({ length: 50 }, (_, i) => ({
  				id: i + 1,
  				name: `V2 Row ${i + 1}`
  			}))
  			dp.setData(v2)

  			// Must immediately reflect V2 synchronously before nextTick
  			expect(displayRows.value[0].id).toBe(21)
  			expect(displayRows.value[0].name).toBe('V2 Row 21')

  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(displayRows.value[0].name).toBe('V2 Row 21')
  			expect(deliveredRowsCache.value.get(21)?.name).toBe('V2 Row 21')
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('V2 Row 1')
  		})

  		it('re-decrypts and updates displayRows on encrypted provider setData() with identical IDs', async () => {
  			const v1 = Array.from({ length: 40 }, (_, i) => ({
  				id: i + 1,
  				secret: `Secret-v1-${i + 1}`
  			}))
  			const dp = new CFlatClientDataProvider({
  				pageSize: 10,
  				encryption: {
  					enabled: true,
  					key: 'test-virtual-dataset-key-32-chars!',
  					fields: ['secret']
  				}
  			})
  			await dp.setData(v1)

  			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			onScroll({ target: { scrollTop: 20 * 40, clientHeight: 400, scrollHeight: 40 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 50))
  			await nextTick()

  			expect(displayRows.value[0].secret).toBe('Secret-v1-21')

  			const v2 = Array.from({ length: 40 }, (_, i) => ({
  				id: i + 1,
  				secret: `Secret-v2-${i + 1}`
  			}))
  			await dp.setData(v2)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 60))
  			await nextTick()

  			expect(displayRows.value[0].secret).toBe('Secret-v2-21')
  			expect(deliveredRowsCache.value.get(21)?.secret).toBe('Secret-v2-21')
  			expect(deliveredRowsCache.value.get(1)?.secret).toBe('Secret-v2-1')
  		})

  		it('purges stale cached IDs on setData() even when currentPage !== 1 and on empty setData([])', async () => {
  			const v1 = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, label: `Old ${i + 1}` }))
  			const dp = new CFlatClientDataProvider({ pageSize: 10 })
  			dp.setData(v1)

  			const { displayRows, deliveredRowsCache, setCurrentPage, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			// Populate page 1 (IDs 1..10) and page 2 (IDs 11..20) while currentPage becomes 2
  			await setCurrentPage(2)
  			await nextTick()
  			expect(deliveredRowsCache.value.has(1)).toBe(true)
  			expect(deliveredRowsCache.value.get(1)?.label).toBe('Old 1')

  			// Call setData with updated labels while currentPage === 2
  			const v2 = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, label: `New ${i + 1}` }))
  			dp.setData(v2)
  			await nextTick()

  			// Old page 1 entry must have been evicted (not kept stale because curPage === 2)
  			expect(deliveredRowsCache.value.get(1)?.label).not.toBe('Old 1')

  			// Scroll back to top (page 1) and verify fresh V2 label is displayed
  			onScroll({ target: { scrollTop: 0, clientHeight: 400, scrollHeight: 30 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 30))
  			await nextTick()
  			expect(displayRows.value[0].label).toBe('New 1')

  			// Empty setData([]) must clear deliveredRowsCache completely
  			dp.setData([])
  			await nextTick()
  			expect(deliveredRowsCache.value.size).toBe(0)
  			expect(displayRows.value.length).toBe(0)
  		})

  		it('invalidates stale cached rows on refresh() while preserving cache across virtual scroll windows', async () => {
  			let version = 1
  			const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
  			await dp.setPageDataHandler(async (page, size) => {
  				const start = (page - 1) * size
  				return {
  					rowCount: 40,
  					rows: Array.from({ length: size }, (_, i) => ({
  						id: start + i + 1,
  						name: `Srv v${version} #${start + i + 1}`
  					}))
  				}
  			})

  			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 30))
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('Srv v1 #1')

  			// Scroll to page 2: page 1 must remain cached while page 2 is resolved
  			onScroll({ target: { scrollTop: 10 * 40, clientHeight: 400, scrollHeight: 40 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('Srv v1 #1')
  			expect(deliveredRowsCache.value.get(11)?.name).toBe('Srv v1 #11')

  			// Scroll to page 3
  			onScroll({ target: { scrollTop: 20 * 40, clientHeight: 400, scrollHeight: 40 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			expect(displayRows.value[0].name).toBe('Srv v1 #21')

  			// Refresh with new server version -> stale v1 cache must be purged
  			version = 2
  			await dp.refresh(true)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 50))
  			await nextTick()

  			expect(displayRows.value[0].name).toBe('Srv v2 #21')
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('Srv v2 #1')
  		})

  		it('invalidates stale cached rows when allData is mutated in-place and updateMap() is called', async () => {
  			const items = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, title: `Initial ${i + 1}` }))
  			const dp = new CFlatClientDataProvider({ pageSize: 10 })
  			dp.setData(items)

  			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			onScroll({ target: { scrollTop: 20 * 40, clientHeight: 400, scrollHeight: 30 * 40 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(displayRows.value[0].title).toBe('Initial 21')
  			expect(deliveredRowsCache.value.get(21)?.title).toBe('Initial 21')

  			// Mutate row 21 in place with a new object and rebuild map via updateMap()
  			dp.allData[20] = { id: 21, title: 'Mutated 21' }
  			dp.updateMap()

  			expect(displayRows.value[0].title).toBe('Mutated 21')
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(displayRows.value[0].title).toBe('Mutated 21')
  			expect(deliveredRowsCache.value.get(21)?.title).toBe('Mutated 21')
  		})

  		it('purges deliveredRowsCache and deliveredIndexCache when swapping to a different provider with overlapping IDs', async () => {
  			const dp1 = new CFlatClientDataProvider({ pageSize: 10 })
  			await dp1.setData(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `P1-${i + 1}` })))

  			const dp2 = new CFlatClientDataProvider({ pageSize: 10 })
  			await dp2.setData(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `P2-${i + 1}` })))

  			const activeDp = ref<any>(dp1)
  			const { displayRows, deliveredRowsCache } = useVirtualDataset({
  				dataProvider: activeDp,
  				virtualScroll: true,
  				itemHeight: 40,
  				viewportHeight: 400,
  				buffer: 0,
  				pageSize: 10
  			})

  			await nextTick()
  			expect(displayRows.value[0].name).toBe('P1-1')
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('P1-1')

  			// Swap to a different provider instance with overlapping IDs (1..20)
  			activeDp.value = dp2
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(displayRows.value[0].name).toBe('P2-1')
  			expect(deliveredRowsCache.value.get(1)?.name).toBe('P2-1')
  		})

  		it('passes deliveredIndexCache rows to function itemHeight for random-access indices', async () => {
  			const dp = new CFlatClientDataProvider({ pageSize: 5 })
  			await dp.setData(Array.from({ length: 15 }, (_, i) => ({ id: i + 1, tall: i >= 10 })))

  			const seenIndices = new Map<number, any>()
  			const { totalHeight, scrollTop, onScroll } = useVirtualDataset({
  				dataProvider: dp,
  				virtualScroll: true,
  				itemHeight: (row: any, index: number) => {
  					seenIndices.set(index, row)
  					return row?.tall ? 80 : 40
  				},
  				viewportHeight: 200,
  				buffer: 0,
  				pageSize: 5
  			})

  			await nextTick()
  			// Scroll to bottom to trigger page 3 (indices 10..14)
  			scrollTop.value = 400
  			onScroll({ target: { scrollTop: 400, clientHeight: 200 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 40))
  			await nextTick()

  			expect(seenIndices.get(10)?.id).toBe(11)
  			expect(totalHeight.value).toBeGreaterThanOrEqual(600)
  		})
  	})
  })

  describe('useVirtualDataset branch coverage', () => {
  	it('accepts useDataProvider return, reactive pageSize ref, and 0-arg itemHeight getter', async () => {
  		const dp = new CFlatClientDataProvider({
  			pageSize: 5
  		})
  		await dp.setData([{ id: 1, name: 'A', __internal: true }])
  		const bridge = useDataProvider(() => dp)
  		const pageSizeRef = ref(5)
  		const ds = useVirtualDataset({
  			dataProvider: bridge,
  			pageSize: pageSizeRef,
  			itemHeight: () => 40,
  			virtualScroll: false
  		})

  		expect(ds.effectivePageSize.value).toBe(5)
  		pageSizeRef.value = 15
  		await nextTick()
  		expect(ds.effectivePageSize.value).toBe(15)
  	})

  	it('attaches and detaches custom provider .on("change") listener and watches ref dataProvider', async () => {
  		const off1 = vi.fn()
  		const off2 = vi.fn()
  		const dp1: any = {
  			on: vi.fn(() => off1),
  			pageData: [],
  			rowCount: 0,
  			pageSize: 10
  		}
  		const dp2: any = {
  			on: vi.fn(() => undefined),
  			off: off2,
  			pageData: [{ id: 1, label: 'X', __meta: 1 }],
  			rowCount: 1,
  			pageSize: 10
  		}
  		const dpRef = ref(dp1)
  		const ds = useVirtualDataset({
  			dataProvider: dpRef,
  			itemHeight: (_item: any, idx: number) => 30 + idx
  		})

  		expect(dp1.on).toHaveBeenCalledWith('change', expect.any(Function))
  		dpRef.value = dp2
  		await nextTick()
  		expect(off1).toHaveBeenCalled()
  		expect(dp2.on).toHaveBeenCalledWith('change', expect.any(Function))
  		expect(ds.dpFields.value).toEqual(['id', 'label'])
  	})
  })

  describe('window fetch queue deduplication and stale out-of-view pruning', () => {
  	it('aborts stale out-of-view fetches, releases the slot immediately, skips ensureRangeLoaded bypass, and caches only the visible window', async () => {
  		const fetchedRanges: Array<[number, number]> = []
  		const signals: Array<AbortSignal | undefined> = []
  		const resolvers: Array<() => void> = []
  		const ensureRangeLoadedSpy = vi.fn()

  		const customDp: any = {
  			idKey: 'id',
  			pageSize: 10,
  			rowCount: 1500,
  			pageData: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })),
  			ensureRangeLoaded: ensureRangeLoadedSpy,
  			resolveRangeRows: (start: number, end: number, opts?: { signal?: AbortSignal }) => {
  				fetchedRanges.push([start, end])
  				signals.push(opts?.signal)
  				return new Promise(resolve => {
  					resolvers.push(() => {
  						resolve(
  							Array.from({ length: end - start }, (_, i) => ({
  								id: start + i + 1,
  								name: `Row ${start + i + 1}`
  							}))
  						)
  					})
  				})
  			}
  		}

  		const { onScroll, displayRows, deliveredRowsCache } = useVirtualDataset({
  			dataProvider: customDp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 360, // 9 items + 1 boundary = 10 items (indices 0..9 -> page 1 only)
  			buffer: 0,
  			pageSize: 10
  		})

  		await nextTick()
  		// Page 1 is already loaded from pageData
  		expect(fetchedRanges).toEqual([])
  		expect(ensureRangeLoadedSpy).not.toHaveBeenCalled()

  		// Scroll to page 2 (index 10..19) -> starts in-flight fetch for [10, 20]
  		onScroll({ target: { scrollTop: 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()
  		expect(fetchedRanges).toEqual([[10, 20]])
  		expect(signals[0]?.aborted).toBe(false)

  		// Jump immediately to page 122 while page 2 is still in-flight (unresolved)
  		onScroll({ target: { scrollTop: 121 * 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()

  		// Stale page 2 must be aborted immediately and page 122 must start WITHOUT waiting for page 2 to resolve
  		expect(signals[0]?.aborted).toBe(true)
  		expect(fetchedRanges).toEqual([[10, 20], [1210, 1220]])
  		expect(signals[1]?.aborted).toBe(false)
  		expect(ensureRangeLoadedSpy).not.toHaveBeenCalled()

  		// Resolve the stale aborted page 2 fetch; it must be dropped (not cached)
  		resolvers[0]()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()
  		expect(deliveredRowsCache.value.has(11)).toBe(false)

  		// Resolve the currently visible page 122 fetch
  		resolvers[1]()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()

  		expect(displayRows.value[0]?.id).toBe(1211)
  		expect(deliveredRowsCache.value.get(1211)?.name).toBe('Row 1211')

  		// Scrolling back to a previously skipped page (page 50) must still fetch it cleanly
  		onScroll({ target: { scrollTop: 49 * 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()
  		expect(fetchedRanges).toEqual([[10, 20], [1210, 1220], [490, 500]])
  		resolvers[2]()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()
  		expect(displayRows.value[0]?.id).toBe(491)
  	})

  	it('re-fetches immediately instead of leaving permanent skeletons when scrolling away and back before an aborted fetch settles', async () => {
  		const fetchedRanges: Array<[number, number]> = []
  		const signals: Array<AbortSignal | undefined> = []
  		const resolvers: Array<() => void> = []

  		const customDp: any = {
  			idKey: 'id',
  			pageSize: 10,
  			rowCount: 1000,
  			pageData: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })),
  			resolveRangeRows: (start: number, end: number, opts?: { signal?: AbortSignal }) => {
  				fetchedRanges.push([start, end])
  				signals.push(opts?.signal)
  				return new Promise(resolve => {
  					resolvers.push(() => {
  						resolve(
  							Array.from({ length: end - start }, (_, i) => ({
  								id: start + i + 1,
  								name: `Row ${start + i + 1}`
  							}))
  						)
  					})
  				})
  			}
  		}

  		const { onScroll, displayRows } = useVirtualDataset({
  			dataProvider: customDp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 360,
  			buffer: 0,
  			pageSize: 10
  		})

  		await nextTick()

  		// 1. Scroll to page 2
  		onScroll({ target: { scrollTop: 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()
  		expect(fetchedRanges).toEqual([[10, 20]])

  		// 2. Scroll away to page 50 before page 2 resolves -> aborts page 2 fetch, starts page 50
  		onScroll({ target: { scrollTop: 49 * 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()
  		expect(signals[0]?.aborted).toBe(true)
  		expect(fetchedRanges).toEqual([[10, 20], [490, 500]])

  		// 3. Scroll back to page 2 BEFORE the first page 2 promise settles -> aborts page 50, starts a fresh page 2 fetch
  		onScroll({ target: { scrollTop: 10 * 40, clientHeight: 360 } } as any)
  		await nextTick()
  		expect(signals[1]?.aborted).toBe(true)
  		expect(fetchedRanges).toEqual([[10, 20], [490, 500], [10, 20]])
  		expect(signals[2]?.aborted).toBe(false)

  		// 4. First (aborted) page 2 and page 50 settle -> ignored
  		resolvers[0]()
  		resolvers[1]()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()

  		// 5. Fresh page 2 resolves -> renders page 2 cleanly (no permanent skeleton)
  		resolvers[2]()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()
  		expect(displayRows.value[0]?.id).toBe(11)
  		expect((displayRows.value[0] as any).__skeleton).toBeUndefined()
  	})

  	it('deduplicates repeated requests for the same visible window while a fetch is pending or in-flight', async () => {
  		const fetchedRanges: Array<[number, number]> = []
  		const resolvers: Array<() => void> = []

  		const customDp: any = {
  			idKey: 'id',
  			pageSize: 10,
  			rowCount: 100,
  			pageData: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })),
  			resolveRangeRows: (start: number, end: number) => {
  				fetchedRanges.push([start, end])
  				return new Promise(resolve => {
  					resolvers.push(() => {
  						resolve(
  							Array.from({ length: end - start }, (_, i) => ({
  								id: start + i + 1,
  								name: `Row ${start + i + 1}`
  							}))
  						)
  					})
  				})
  			}
  		}

  		const { onScroll, ensureVisiblePagesLoaded } = useVirtualDataset({
  			dataProvider: customDp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 560, // 14 items + 1 boundary = 15 items (spans 2 pages)
  			buffer: 0,
  			pageSize: 10
  		})

  		await nextTick()
  		// Scroll to indices 15..29 (pages 2 and 3)
  		onScroll({ target: { scrollTop: 15 * 40, clientHeight: 560 } } as any)
  		await nextTick()

  		// Repeatedly trigger ensureVisiblePagesLoaded for the exact same visible range
  		ensureVisiblePagesLoaded()
  		ensureVisiblePagesLoaded()
  		ensureVisiblePagesLoaded()

  		// Resolve all queued fetches
  		while (resolvers.length > 0) {
  			const next = resolvers.shift()!
  			next()
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 10))
  			await nextTick()
  		}

  		// Pages 2 ([10, 20]) and 3 ([20, 30]) must each be fetched exactly once
  		expect(fetchedRanges).toEqual([[10, 20], [20, 30]])
  	})

  	it('surfaces window fetch errors on error ref, replaces permanent skeletons with error rows, and recovers on invalidateCache', async () => {
  		const fetchErr = new Error('Network timeout on page 2')
  		let shouldFail = true
  		let fetchCount = 0

  		const customDp: any = {
  			idKey: 'id',
  			pageSize: 10,
  			rowCount: 100,
  			pageData: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })),
  			resolveRangeRows: async (start: number, end: number) => {
  				fetchCount++
  				if (shouldFail) throw fetchErr
  				return Array.from({ length: end - start }, (_, i) => ({
  					id: start + i + 1,
  					name: `Row ${start + i + 1}`
  				}))
  			}
  		}

  		const { onScroll, displayRows, error, invalidateCache } = useVirtualDataset({
  			dataProvider: customDp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 360,
  			buffer: 0,
  			pageSize: 10
  		})

  		await nextTick()
  		expect(error.value).toBeNull()

  		// Scroll to page 2 (indices 10..19) which fails
  		await (globalThis as any).allowExpectedWarnings(async () => {
  			onScroll({ target: { scrollTop: 10 * 40, clientHeight: 360 } } as any)
  			await nextTick()
  			await new Promise(resolve => setTimeout(resolve, 10))
  			await nextTick()
  		})

  		expect(error.value).toBe(fetchErr)
  		expect(displayRows.value.length).toBeGreaterThan(0)
  		expect((displayRows.value[0] as any).__skeleton).toBe(false)
  		expect((displayRows.value[0] as any).__error).toBe(true)
  		expect((displayRows.value[0] as any).error).toBe(fetchErr)
  		expect(fetchCount).toBe(1)

  		// Recovery via invalidateCache retries cleanly and clears error + error rows
  		shouldFail = false
  		invalidateCache()
  		await nextTick()
  		await new Promise(resolve => setTimeout(resolve, 10))
  		await nextTick()

  		expect(error.value).toBeNull()
  		expect((displayRows.value[0] as any).__error).toBeUndefined()
  		expect((displayRows.value[0] as any).__skeleton).toBeUndefined()
  		expect(displayRows.value[0]?.id).toBe(11)
  		expect(fetchCount).toBe(2)
  	})
  })
})
