import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKComboboxLogic } from './KCombobox.logic'

describe('useKComboboxLogic Unit & Accessibility Tests', () => {
	const createMockProvider = (data: any[] = []) => ({
		pageData: ref(data),
		allData: ref(data),
		loading: ref(false),
		filter: ref(null),
		setFilter: vi.fn(),
	} as any)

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
	})

	it('handles multiselect selection and deselection', () => {
		const emit = vi.fn()
		const mockProvider = createMockProvider()
		const { selectItem, selectedItems } = useKComboboxLogic(
			{ dataProvider: mockProvider, labelField: 'name', valueField: 'id', multiSelect: true },
			emit
		)

		const item1 = { id: 1, name: 'Item 1' }
		const item2 = { id: 2, name: 'Item 2' }

		selectItem(item1)
		selectItem(item2)

		expect(selectedItems.value?.length).toBe(2)
		expect(emit).toHaveBeenLastCalledWith('update:modelValue', [1, 2])

		// Deselect item1
		selectItem(item1)
		expect(selectedItems.value?.length).toBe(1)
		expect(emit).toHaveBeenLastCalledWith('update:modelValue', [2])
	})

	it('limits max displayed items and appends count overflow indicator tag', () => {
		const emit = vi.fn()
		const mockProvider = createMockProvider()
		const { selectItem, getSelectedContent } = useKComboboxLogic(
			{ dataProvider: mockProvider, labelField: 'name', multiSelect: true, maxSelectedDisplay: 2 },
			emit
		)

		selectItem({ id: 1, name: 'A' })
		selectItem({ id: 2, name: 'B' })
		selectItem({ id: 3, name: 'C' })
		selectItem({ id: 4, name: 'D' })

		const content = getSelectedContent()
		expect(content.length).toBe(3) // 2 displayed + 1 "+2" tag
		expect(content[2].name).toBe('+2')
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
		const mockProvider = {
			...createMockProvider([{ id: 1, name: 'Apple', status: 'active' }]),
			filter: ref(existingFilter)
		}

		useKComboboxLogic(
			{ dataProvider: mockProvider, labelField: 'name', searchbox: true },
			emit
		)

		// Must not call setFilter(null) and destroy the shared provider's active filter!
		expect(mockProvider.setFilter).not.toHaveBeenCalledWith(null)
		expect(mockProvider.filter.value).toEqual(existingFilter)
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
})
