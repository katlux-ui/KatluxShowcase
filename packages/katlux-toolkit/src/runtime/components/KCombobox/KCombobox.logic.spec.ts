import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKComboboxLogic } from './KCombobox.logic'

describe('useKComboboxLogic Unit Tests', () => {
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
})
