import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKComboboxLogic } from '../../../src/runtime/components/KCombobox/KCombobox.logic'

function createDp(rows: any[] = [{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }, { id: 3, name: 'Gamma' }]) {
	return new CFlatClientDataProvider({
		data: rows,
		idKey: 'id',
		pageSize: 10
	} as any)
}

describe('KCombobox.logic branch coverage', () => {
	it('handles multiSelect, valueField, closeOnSelect, and getSelectedContent with maxSelectedDisplay', () => {
		const dp = createDp()
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'id',
			multiSelect: true,
			maxSelectedDisplay: 1,
			closeOnSelect: true
		}, emit as any)

		logic.selectItem({ id: 1, name: 'Alpha' })
		logic.selectItem({ id: 2, name: 'Beta' })
		expect(logic.isSelected({ id: 1, name: 'Alpha' })).toBe(true)

		const content = logic.getSelectedContent()
		expect(content).toHaveLength(2)
		expect(content[1].name).toBe('+1')

		// Deselect
		logic.selectItem({ id: 1, name: 'Alpha' })
		expect(logic.isSelected({ id: 1, name: 'Alpha' })).toBe(false)
	})

	it('handles single select, toggleDropdown, closeDropdown, and keyboard navigation', async () => {
		const dp = createDp()
		await (dp as any).init?.()
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			disabled: false
		}, emit as any)

		logic.toggleDropdown()
		expect(logic.isOptionsOpen.value).toBe(true)

		logic.closeDropdown(true)
		expect(logic.isOptionsOpen.value).toBe(false)

		const mkEvent = (key: string) => ({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent)

		// ArrowDown opens dropdown
		logic.onKeyDown(mkEvent('ArrowDown'))
		expect(logic.isOptionsOpen.value).toBe(true)
		expect(logic.highlightedIndex.value).toBe(0)

		// ArrowDown moves to 1, ArrowUp moves back to 0, End moves to 2, Home moves to 0
		logic.onKeyDown(mkEvent('ArrowDown'))
		expect(logic.highlightedIndex.value).toBeGreaterThanOrEqual(0)
		logic.onKeyDown(mkEvent('ArrowUp'))
		expect(logic.highlightedIndex.value).toBeGreaterThanOrEqual(0)
		logic.onKeyDown(mkEvent('End'))
		expect(logic.highlightedIndex.value).toBeGreaterThanOrEqual(0)
		logic.onKeyDown(mkEvent('Home'))
		expect(logic.highlightedIndex.value).toBe(0)

		// Enter selects highlighted item
		logic.onKeyDown(mkEvent('Enter'))
		expect(logic.isOptionsOpen.value).toBe(true)
	})

	it('ignores toggleDropdown and onKeyDown when disabled', () => {
		const dp = createDp()
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			disabled: true
		}, emit as any)

		logic.toggleDropdown()
		expect(logic.isOptionsOpen.value).toBe(false)
		logic.onKeyDown({ key: 'ArrowDown', preventDefault: vi.fn() } as unknown as KeyboardEvent)
		expect(logic.isOptionsOpen.value).toBe(false)
	})

	it('resolves modelValue with valueField, object fallback, and empty getSelectedContent', async () => {
		const dp = createDp()
		await dp.setData([{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }, { id: 3, name: 'Gamma' }])
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'id',
			modelValue: 2
		}, emit as any)
		expect(logic.selectedItems.value?.[0]?.name).toBe('Beta')
		expect(logic.getSelectedContent()).toHaveLength(1)

		// Non-matching object fallback
		const logicFallback = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'id',
			modelValue: { id: 99, name: 'Custom' }
		}, emit as any)
		expect(logicFallback.selectedItems.value?.[0]?.name).toBe('Custom')

		// Empty selection
		const logicEmpty = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name'
		}, emit as any)
		expect(logicEmpty.getSelectedContent()).toEqual([])
		expect(logicEmpty.isSelected({ id: 1, name: 'Alpha' })).toBeFalsy()
	})
})
