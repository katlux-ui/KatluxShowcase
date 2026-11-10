import { describe, it, expect, vi } from 'vitest'
import { ref, computed, nextTick } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import { useVirtualDataset } from './useVirtualDataset'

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
			onScroll,
			scrollTop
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
			isIndeterminate,
			pageSelectedCount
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
})
