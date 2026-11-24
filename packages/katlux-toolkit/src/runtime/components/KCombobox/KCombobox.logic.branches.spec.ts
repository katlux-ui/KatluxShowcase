import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKComboboxLogic } from './KCombobox.logic'

describe('KCombobox.logic — branch coverage', () => {
	it('initializes single-select and multi-select modes with various props', () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, label: 'One', value: 'one' },
				{ id: 2, label: 'Two', value: 'two' },
			],
		})
		const emit = vi.fn()
		const single = useKComboboxLogic(
			{
				dataProvider: dp,
				labelField: 'label',
				valueField: 'value',
				modelValue: 'one',
				searchbox: true,
				closeOnSelect: true,
			},
			emit
		)
		expect(single).toBeDefined()

		const multi = useKComboboxLogic(
			{
				dataProvider: dp,
				labelField: 'label',
				valueField: 'value',
				multiSelect: true,
				maxSelectedDisplay: 1,
				modelValue: ['one', 'two'],
				virtualScroll: true,
				itemHeight: 32,
			},
			emit
		)
		expect(multi).toBeDefined()

		// Exercise single-select methods
		single.toggleDropdown()
		expect(single.isOptionsOpen.value).toBe(true)
		single.closeDropdown()
		expect(single.isOptionsOpen.value).toBe(false)
		single.selectItem({ id: 2, label: 'Two', value: 'two' })
		expect(emit).toHaveBeenCalledWith('update:modelValue', 'two')
		expect(single.isSelected({ id: 1, label: 'One', value: 'one' })).toBe(false)
		expect(single.getSelectedContent()).toBeDefined()

		// Exercise multi-select methods and keyboard navigation
		multi.toggleDropdown()
		multi.setHighlightedIndex(0)
		multi.onKeyDown({ key: 'ArrowDown', preventDefault: () => {} } as any)
		multi.onKeyDown({ key: 'ArrowUp', preventDefault: () => {} } as any)
		multi.onKeyDown({ key: 'Home', preventDefault: () => {} } as any)
		multi.onKeyDown({ key: 'End', preventDefault: () => {} } as any)
		multi.onKeyDown({ key: 'Enter', preventDefault: () => {} } as any)
		multi.onKeyDown({ key: 'Escape', preventDefault: () => {} } as any)
		multi.searchtext.value = 'Two'
		expect(multi.filteredOptions.value).toBeDefined()
		multi.selectItem({ id: 1, label: 'One', value: 'one' })
		expect(multi.getSelectedContent()).toBeDefined()
	})
})
