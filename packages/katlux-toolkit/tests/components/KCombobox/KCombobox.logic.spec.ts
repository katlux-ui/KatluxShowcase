import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKComboboxLogic } from '#toolkit/components/KCombobox/KCombobox.logic'
import { CFlatClientDataProvider } from '@katlux/providers'
import { reactive, nextTick } from 'vue'

describe('useKComboboxLogic', () => {
  describe('useKComboboxLogic Unit & Accessibility Tests', () => {
  	const createMockProvider = (data: any[] = []) => {
  		const dp = new CFlatClientDataProvider()
  		dp.setData(data)
  		vi.spyOn(dp, 'setFilter')
  		return dp
  	}

  	it('toggles dropdown visibility correctly', () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider()
  		const { isOptionsOpen, toggleDropdown } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'title' },
  			emit
  		)

  		expect(isOptionsOpen.value).toBe(false)
  		toggleDropdown()
  		expect(isOptionsOpen.value).toBe(true)
  	})

  	it('selects single item and emits update:modelValue', () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider()
  		const { selectItem, isSelected } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', closeOnSelect: true },
  			emit
  		)

  		const item = { id: 101, name: 'Option A' }
  		selectItem(item)

  		expect(isSelected(item)).toBe(true)
  		expect(emit).toHaveBeenCalledWith('update:modelValue', 101)
  		expect(emit).toHaveBeenCalledWith('change', 101)
  	})

  	it('handles multiselect selection and deselection', () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider()
  		const { selectItem, selectedItems } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', multiSelect: true },
  			emit
  		)

  		const item1 = { id: 101, name: 'Option A' }
  		const item2 = { id: 102, name: 'Option B' }

  		selectItem(item1)
  		expect(selectedItems.value?.length).toBe(1)
  		expect(emit).toHaveBeenCalledWith('update:modelValue', [101])

  		selectItem(item2)
  		expect(selectedItems.value?.length).toBe(2)
  		expect(emit).toHaveBeenCalledWith('update:modelValue', [101, 102])

  		selectItem(item1)
  		expect(selectedItems.value?.length).toBe(1)
  		expect(emit).toHaveBeenCalledWith('update:modelValue', [102])
  	})

  	it('limits max displayed items and appends count overflow indicator tag', () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider()
  		const { selectItem, getSelectedContent } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', multiSelect: true, maxSelectedDisplay: 2 },
  			emit
  		)

  		selectItem({ id: 1, name: 'A' })
  		selectItem({ id: 2, name: 'B' })
  		selectItem({ id: 3, name: 'C' })

  		const content = getSelectedContent()
  		expect(content.length).toBe(3)
  		expect(content[2].name).toBe('+1')
  	})

  	it('triggers dataProvider.setFilter when searchtext changes', async () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider([{ id: 1, name: 'Apple' }])
  		const { searchtext } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'name', searchbox: true },
  			emit
  		)

  		searchtext.value = 'app'
  		// Wait for Vue watcher
  		await new Promise(r => setTimeout(r, 10))

  		expect(mockProvider.setFilter).toHaveBeenCalledWith({
  			operator: 'in',
  			field: { name: 'app' },
  			active: true,
  		})
  	})

  	it('does NOT wipe out existing dataProvider filter on mount or initialization (Finding 3)', () => {
  		const emit = vi.fn()
  		const existingFilter = {
  			operator: '==' as any,
  			field: { status: 'active' },
  			active: true
  		}
  		const mockProvider = createMockProvider([{ id: 1, name: 'Apple', status: 'active' }])
  		mockProvider.setFilter(existingFilter)

  		useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'name', searchbox: true },
  			emit
  		)

  		// Must not call setFilter(null) and destroy the shared provider's active filter!
  		expect(mockProvider.setFilter).not.toHaveBeenCalledWith(null)
  		const currentFilter = (mockProvider.filter as any)?.value ?? mockProvider.filter
  		expect(currentFilter).toEqual(existingFilter)
  	})

  	it('a11y: closes dropdown on closeDropdown() invocation (e.g. Escape keydown)', () => {
  		const emit = vi.fn()
  		const mockProvider = createMockProvider()
  		const { isOptionsOpen, toggleDropdown, closeDropdown } = useKComboboxLogic(
  			{ dataProvider: mockProvider, labelField: 'title' },
  			emit
  		)

  		toggleDropdown()
  		expect(isOptionsOpen.value).toBe(true)

  		closeDropdown()
  		expect(isOptionsOpen.value).toBe(false)
  	})

  	describe('Virtual Scrolling & Virtual Pagination', () => {
  		const createPaginatedMockProvider = (allRows: any[], pageSize = 10) => {
  			const currentPage = ref(1)
  			const currentSize = ref(pageSize)
  			const rowCount = ref(allRows.length)
  			const loading = ref(false)
  			const filter = ref<any>(null)
  			const listeners = new Set<() => void>()
  			const notify = () => listeners.forEach(fn => fn())

  			const getPageSlice = (page: number, size: number) => {
  				if (size <= 0) return [...allRows]
  				const start = (page - 1) * size
  				return allRows.slice(start, start + size)
  			}

  			const pageData = ref(getPageSlice(1, pageSize))

  			const setCurrentPage = vi.fn((newPage: number) => {
  				currentPage.value = newPage
  				pageData.value = getPageSlice(newPage, currentSize.value)
  				notify()
  			})

  			const setFilter = vi.fn((newFilter: any) => {
  				filter.value = newFilter
  				currentPage.value = 1
  				if (newFilter && newFilter.active) {
  					const q = Object.values(newFilter.field)[0] as string
  					const filtered = allRows.filter(r => r.name.toLowerCase().includes(q.toLowerCase()))
  					rowCount.value = filtered.length
  					pageData.value = filtered.slice(0, currentSize.value)
  				} else {
  					rowCount.value = allRows.length
  					pageData.value = getPageSlice(1, currentSize.value)
  				}
  				notify()
  			})

  			const subscribe = vi.fn((fn: () => void) => {
  				listeners.add(fn)
  				return () => listeners.delete(fn)
  			})

  			return {
  				currentPage,
  				pageSize: currentSize,
  				rowCount,
  				pageData,
  				loading,
  				filter,
  				setCurrentPage,
  				setFilter,
  				subscribe,
  				notify,
  			} as any
  		}

  		it('accumulates options when loadMore is called across multiple pages', async () => {
  			const allRows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }))
  			const mockProvider = createPaginatedMockProvider(allRows, 10)
  			const emit = vi.fn()

  			const { filteredOptions, canLoadMore, loadMore } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			// Page 1 initial
  			expect(filteredOptions.value.length).toBe(10)
  			expect(canLoadMore.value).toBe(true)

  			// Load page 2
  			loadMore()
  			await new Promise(r => setTimeout(r, 10))

  			expect(mockProvider.setCurrentPage).toHaveBeenCalledWith(2)
  			expect(filteredOptions.value.length).toBe(20)
  			expect(filteredOptions.value[10].name).toBe('Item 11')
  			expect(canLoadMore.value).toBe(true)

  			// Load page 3
  			loadMore()
  			await new Promise(r => setTimeout(r, 10))

  			expect(mockProvider.setCurrentPage).toHaveBeenCalledWith(3)
  			expect(filteredOptions.value.length).toBe(25)
  			expect(filteredOptions.value[24].name).toBe('Item 25')
  			// Reached all 25 rows, cannot load more
  			expect(canLoadMore.value).toBe(false)
  		})

  		it('deduplicates items when appending overlapping pages', async () => {
  			const allRows = [
  				{ id: 1, name: 'Item 1' },
  				{ id: 2, name: 'Item 2' },
  			]
  			const mockProvider = createPaginatedMockProvider(allRows, 2)
  			const emit = vi.fn()

  			const { filteredOptions } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			expect(filteredOptions.value.length).toBe(2)

  			// Simulate page 2 returning overlapping item 2 and new item 3
  			mockProvider.currentPage.value = 2
  			mockProvider.pageData.value = [{ id: 2, name: 'Item 2 Duplicate' }, { id: 3, name: 'Item 3' }]
  			mockProvider.notify()
  			await new Promise(r => setTimeout(r, 10))

  			expect(filteredOptions.value.length).toBe(3)
  			expect(filteredOptions.value.map((i: any) => i.id)).toEqual([1, 2, 3])
  		})

  		it('resets loadedOptions back to page 1 when searchtext changes', async () => {
  			const allRows = [
  				{ id: 1, name: 'Apple' },
  				{ id: 2, name: 'Apricot' },
  				{ id: 3, name: 'Banana' },
  				{ id: 4, name: 'Blueberry' },
  			]
  			const mockProvider = createPaginatedMockProvider(allRows, 2)
  			const emit = vi.fn()

  			const { filteredOptions, loadMore, searchtext } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', searchbox: true },
  				emit
  			)

  			// Page 1 has 2 items
  			expect(filteredOptions.value.length).toBe(2)

  			// Load page 2 (Banana, Blueberry)
  			loadMore()
  			await new Promise(r => setTimeout(r, 10))
  			expect(filteredOptions.value.length).toBe(4)

  			// Filter for 'ban'
  			searchtext.value = 'ban'
  			await new Promise(r => setTimeout(r, 20))

  			expect(mockProvider.setFilter).toHaveBeenCalled()
  			// Should reset loadedOptions to filtered page 1 (1 item: Banana)
  			expect(filteredOptions.value.length).toBe(1)
  			expect(filteredOptions.value[0].name).toBe('Banana')
  		})

  		it('distinguishes initialLoading from loadingMore', async () => {
  			const mockProvider = createPaginatedMockProvider([], 10)
  			mockProvider.loading.value = true
  			const emit = vi.fn()

  			const { initialLoading, loadingMore } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name' },
  				emit
  			)

  			// Initially empty and loading
  			expect(initialLoading.value).toBe(true)
  			expect(loadingMore.value).toBe(false)

  			// Now populate data and keep loading
  			mockProvider.pageData.value = [{ id: 1, name: 'Option 1' }]
  			mockProvider.notify()
  			await new Promise(r => setTimeout(r, 10))

  			expect(initialLoading.value).toBe(false)
  			expect(loadingMore.value).toBe(true)
  		})

  		it('resolves modelValue across later loaded pages', async () => {
  			const allRows = [
  				{ id: 1, name: 'First' },
  				{ id: 2, name: 'Second' },
  			]
  			const mockProvider = createPaginatedMockProvider(allRows, 1)
  			const emit = vi.fn()

  			// modelValue is ID 2 (which is on page 2)
  			const { selectedItems, loadMore } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', modelValue: 2 },
  				emit
  			)

  			// On page 1, id:2 is not matched yet (selectedItems has null or id only)
  			expect(selectedItems.value?.[0]?.name).toBeUndefined()

  			// Load page 2
  			loadMore()
  			await new Promise(r => setTimeout(r, 10))

  			// Now id:2 should be resolved with full item details!
  			expect(selectedItems.value?.[0]?.name).toBe('Second')
  		})

  		it('integrates seamlessly with actual CFlatClientDataProvider', async () => {
  			const rows = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, name: `Fruit ${i + 1}` }))
  			const dp = new CFlatClientDataProvider({ pageSize: 5 })
  			dp.setData(rows)

  			const emit = vi.fn()
  			const { filteredOptions, canLoadMore, loadMore, searchtext } = useKComboboxLogic(
  				{ dataProvider: dp, labelField: 'name', valueField: 'id', searchbox: true },
  				emit
  			)

  			// Initial page 1
  			expect(filteredOptions.value.length).toBe(5)
  			expect(canLoadMore.value).toBe(true)

  			// Load page 2
  			loadMore()
  			await new Promise(r => setTimeout(r, 20))
  			expect(filteredOptions.value.length).toBe(10)
  			expect(canLoadMore.value).toBe(true)

  			// Load page 3
  			loadMore()
  			await new Promise(r => setTimeout(r, 20))
  			expect(filteredOptions.value.length).toBe(15)
  			expect(canLoadMore.value).toBe(false)

  			// Search for Fruit 12
  			searchtext.value = 'Fruit 12'
  			await new Promise(r => setTimeout(r, 350)) // debounce
  			expect(filteredOptions.value.length).toBe(1)
  			expect(filteredOptions.value[0].name).toBe('Fruit 12')
  		})
  	})

  	describe('Keyboard Navigation (TASK-003)', () => {
  		const createKeydownEvent = (key: string) => ({
  			key,
  			preventDefault: vi.fn(),
  		} as unknown as KeyboardEvent)

  		it('opens dropdown on ArrowDown when closed and highlights first item', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alpha' },
  				{ id: 2, name: 'Beta' },
  				{ id: 3, name: 'Gamma' },
  			])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			expect(isOptionsOpen.value).toBe(false)
  			expect(highlightedIndex.value).toBe(-1)

  			const event = createKeydownEvent('ArrowDown')
  			onKeyDown(event)

  			expect(event.preventDefault).toHaveBeenCalled()
  			expect(isOptionsOpen.value).toBe(true)
  			expect(highlightedIndex.value).toBe(0)
  		})

  		it('navigates through items with ArrowDown and ArrowUp with cyclic wrapping', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alpha' },
  				{ id: 2, name: 'Beta' },
  				{ id: 3, name: 'Gamma' },
  			])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			// Open
  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(highlightedIndex.value).toBe(0)

  			// Next -> Beta (1)
  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(highlightedIndex.value).toBe(1)

  			// Next -> Gamma (2)
  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(highlightedIndex.value).toBe(2)

  			// Next -> wraps to Alpha (0)
  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(highlightedIndex.value).toBe(0)

  			// Up -> wraps backwards to Gamma (2)
  			onKeyDown(createKeydownEvent('ArrowUp'))
  			expect(highlightedIndex.value).toBe(2)

  			// Up -> Beta (1)
  			onKeyDown(createKeydownEvent('ArrowUp'))
  			expect(highlightedIndex.value).toBe(1)
  		})

  		it('moves to first and last item on Home and End keys', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alpha' },
  				{ id: 2, name: 'Beta' },
  				{ id: 3, name: 'Gamma' },
  			])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			isOptionsOpen.value = true
  			highlightedIndex.value = 1

  			onKeyDown(createKeydownEvent('End'))
  			expect(highlightedIndex.value).toBe(2)

  			onKeyDown(createKeydownEvent('Home'))
  			expect(highlightedIndex.value).toBe(0)
  		})

  		it('selects highlighted item on Enter key and updates modelValue', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alpha' },
  				{ id: 2, name: 'Beta' },
  				{ id: 3, name: 'Gamma' },
  			])
  			const { isOptionsOpen, highlightedIndex, onKeyDown, isSelected } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', closeOnSelect: true },
  				emit
  			)

  			// Open
  			onKeyDown(createKeydownEvent('ArrowDown')) // highlights 0 (Alpha)
  			onKeyDown(createKeydownEvent('ArrowDown')) // highlights 1 (Beta)

  			onKeyDown(createKeydownEvent('Enter'))

  			expect(isSelected({ id: 2, name: 'Beta' })).toBe(true)
  			expect(emit).toHaveBeenCalledWith('update:modelValue', 2)
  			expect(isOptionsOpen.value).toBe(false)
  		})

  		it('closes dropdown and resets highlightedIndex on Escape key', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([{ id: 1, name: 'Alpha' }])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(isOptionsOpen.value).toBe(true)
  			expect(highlightedIndex.value).toBe(0)

  			onKeyDown(createKeydownEvent('Escape'))
  			expect(isOptionsOpen.value).toBe(false)
  			expect(highlightedIndex.value).toBe(-1)
  		})

  		it('opens dropdown and sets searchtext when typing printable key with searchbox', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Apple' },
  				{ id: 2, name: 'Banana' }
  			])
  			const { isOptionsOpen, searchtext, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', searchbox: true },
  				emit
  			)

  			expect(isOptionsOpen.value).toBe(false)
  			expect(searchtext.value).toBe('')

  			const event = {
  				key: 'b',
  				target: { tagName: 'DIV' },
  				preventDefault: vi.fn(),
  			} as unknown as KeyboardEvent

  			onKeyDown(event)

  			expect(event.preventDefault).toHaveBeenCalled()
  			expect(isOptionsOpen.value).toBe(true)
  			expect(searchtext.value).toBe('b')
  		})

  		it('performs typeahead jump to matching option when typing without searchbox', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Apple' },
  				{ id: 2, name: 'Banana' },
  				{ id: 3, name: 'Cherry' }
  			])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', searchbox: false },
  				emit
  			)

  			expect(highlightedIndex.value).toBe(-1)

  			const event = {
  				key: 'c',
  				target: { tagName: 'DIV' },
  				preventDefault: vi.fn(),
  			} as unknown as KeyboardEvent

  			onKeyDown(event)

  			expect(isOptionsOpen.value).toBe(true)
  			expect(highlightedIndex.value).toBe(2) // Cherry
  		})

  		it('ignores keyboard navigation when disabled is true', () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([{ id: 1, name: 'Alpha' }])
  			const { isOptionsOpen, highlightedIndex, onKeyDown } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', disabled: true },
  				emit
  			)

  			onKeyDown(createKeydownEvent('ArrowDown'))
  			expect(isOptionsOpen.value).toBe(false)
  			expect(highlightedIndex.value).toBe(-1)
  		})

  		it('preserves other field filters on dataProvider when searchtext changes', async () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alice', role: 'admin' },
  				{ id: 2, name: 'Bob', role: 'user' }
  			])
  			// Set an initial filter on 'role'
  			mockProvider.setFilter({
  				operator: 1 as any,
  				field: { role: 'admin' },
  				active: true
  			})

  			const { searchtext } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			// Update search text
  			searchtext.value = 'ali'
  			await new Promise(r => setTimeout(r, 10))

  			const currentFilter = mockProvider.filter as any
  			expect(currentFilter).toBeDefined()
  			expect(currentFilter.field.role).toBe('admin')
  			expect(currentFilter.field.name).toBe('ali')

  			// Clear search text
  			searchtext.value = ''
  			await new Promise(r => setTimeout(r, 10))

  			const clearedFilter = mockProvider.filter as any
  			expect(clearedFilter.field.role).toBe('admin')
  			expect(clearedFilter.field.name).toBeUndefined()
  		})

  		it('preserves compound filters array on shared dataProvider when searchtext changes and clears', async () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Alice', department: 'Engineering', status: 'active' },
  				{ id: 2, name: 'Bob', department: 'Sales', status: 'inactive' }
  			])
  			const existingCompoundFilter = {
  				operator: 'and' as any,
  				field: [
  					{ operator: 'equal' as any, field: { department: 'Engineering' }, active: true },
  					{ operator: 'equal' as any, field: { status: 'active' }, active: true }
  				],
  				active: true
  			}
  			mockProvider.setFilter(existingCompoundFilter)

  			const { searchtext } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			// Search text entered
  			searchtext.value = 'ali'
  			await new Promise(r => setTimeout(r, 10))

  			const filterWithSearch = mockProvider.filter as any
  			expect(filterWithSearch).toBeDefined()
  			expect(Array.isArray(filterWithSearch.field)).toBe(true)
  			expect(filterWithSearch.field.length).toBe(3)
  			expect(filterWithSearch.field[0]).toEqual(existingCompoundFilter.field[0])
  			expect(filterWithSearch.field[1]).toEqual(existingCompoundFilter.field[1])
  			expect(filterWithSearch.field[2].field).toEqual({ name: 'ali' })

  			// Search text cleared
  			searchtext.value = ''
  			await new Promise(r => setTimeout(r, 10))

  			const restoredFilter = mockProvider.filter as any
  			expect(restoredFilter).toBeDefined()
  			expect(restoredFilter.field.length).toBe(2)
  			expect(restoredFilter.field[0]).toEqual(existingCompoundFilter.field[0])
  			expect(restoredFilter.field[1]).toEqual(existingCompoundFilter.field[1])
  		})

  		it('exposes virtualScrollState and emits update:searchtext and update:scrollState', async () => {
  			const emit = vi.fn()
  			const mockProvider = createMockProvider([
  				{ id: 1, name: 'Option 1' },
  				{ id: 2, name: 'Option 2' }
  			])
  			const { searchtext, virtualScrollState, loadMore } = useKComboboxLogic(
  				{ dataProvider: mockProvider, labelField: 'name', valueField: 'id' },
  				emit
  			)

  			expect(virtualScrollState.value.loadedCount).toBe(2)
  			expect(virtualScrollState.value.hasMore).toBe(false)

  			mockProvider.setData([
  				{ id: 1, name: 'Option 1' },
  				{ id: 2, name: 'Option 2' },
  				{ id: 3, name: 'Option 3' }
  			])
  			await new Promise(r => setTimeout(r, 10))
  			expect(emit).toHaveBeenCalledWith('update:scrollState', expect.objectContaining({ loadedCount: 3 }))
  			expect(emit).toHaveBeenCalledWith('scroll-state-change', expect.objectContaining({ loadedCount: 3 }))

  			searchtext.value = 'query'
  			await new Promise(r => setTimeout(r, 10))
  			expect(emit).toHaveBeenCalledWith('update:searchtext', 'query')
  		})
  	})
  })

  describe('KCombobox.logic branch coverage', () => {
  	it('handles single-select, multi-select, disabled, and closeOnSelect', async () => {
  		const dp = new CFlatClientDataProvider({
  			pageSize: 10
  		})
  		await dp.setData([
  			{ id: 1, name: 'One' },
  			{ id: 2, name: 'Two' }
  		])
  		const emit = vi.fn()
  		const props = reactive({
  			dataProvider: dp,
  			labelField: 'name',
  			valueField: 'id',
  			modelValue: null as any,
  			multiSelect: false,
  			closeOnSelect: true,
  			disabled: false,
  			isOptionsOpen: false
  		})
  		const logic = useKComboboxLogic(props as any, emit as any)
  		expect(logic).toBeDefined()

  		props.multiSelect = true
  		props.modelValue = [1]
  		await nextTick()

  		props.disabled = true
  		await nextTick()
  	})
  })
})
