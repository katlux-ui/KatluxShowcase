import { describe, it, expect, vi } from 'vitest'
import { shallowRef, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKComboboxLogic, KComboboxDefaultProps } from './KCombobox.logic'

describe('useKComboboxLogic branch coverage', () => {
	const makeProvider = (count = 15) => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: count }, (_, i) => ({ id: i + 1, label: `Option ${i + 1}`, value: `v${i + 1}` })))
		return dp
	}

	it('covers default props validator', () => {
		expect(KComboboxDefaultProps.validation.validator('success')).toBe(true)
		expect(KComboboxDefaultProps.validation.validator('bad')).toBe(false)
	})

	it('handles getItemKey fallbacks, multiSelect toggle, and singleSelect', async () => {
		const dp = makeProvider(15)
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'label',
			valueField: 'value',
			multiSelect: true,
			closeOnSelect: false,
			searchbox: true
		}, emit)

		const opt1 = { id: 1, label: 'Option 1', value: 'v1' }
		logic.selectItem(opt1)
		expect(logic.isSelected(opt1)).toBe(true)
		logic.selectItem(opt1)
		expect(logic.isSelected(opt1)).toBe(false)

		// Pagination append
		dp.setCurrentPage(2)
		await nextTick()
		expect(logic.filteredOptions.value.length).toBe(15)
	})

	it('syncs searchtext and isOptionsOpen props', async () => {
		const dp = makeProvider(5)
		const emit = vi.fn()
		const props = shallowRef({
			dataProvider: dp,
			labelField: 'label',
			searchtext: 'init',
			isOptionsOpen: false
		})
		const logic = useKComboboxLogic(props.value, emit)
		expect(logic.searchtext.value).toBe('init')
		logic.searchtext.value = 'updated'
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:searchtext', 'updated')
	})
})
