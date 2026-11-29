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

		logic.toggleDropdown()
		expect(logic.isOptionsOpen.value).toBe(true)
		const initialFocusId = logic.focusRequestId.value

		logic.selectItem({ id: 1, name: 'Alpha' })
		expect(logic.isOptionsOpen.value).toBe(false)
		expect(logic.focusRequestId.value).toBe(initialFocusId + 1)
		expect(emit).toHaveBeenCalledWith('update:modelValue', [1])

		logic.selectItem({ id: 2, name: 'Beta' })
		expect(logic.isSelected({ id: 1, name: 'Alpha' })).toBe(true)
		expect(logic.isSelected({ id: 2, name: 'Beta' })).toBe(true)
		expect(emit).toHaveBeenLastCalledWith('update:modelValue', [1, 2])

		const content = logic.getSelectedContent()
		expect(content).toEqual([{ id: 1, name: 'Alpha' }, { name: '+1' }])

		// Deselect removes item and emits updated valueField array
		logic.selectItem({ id: 1, name: 'Alpha' })
		expect(logic.isSelected({ id: 1, name: 'Alpha' })).toBe(false)
		expect(logic.isSelected({ id: 2, name: 'Beta' })).toBe(true)
		expect(emit).toHaveBeenLastCalledWith('update:modelValue', [2])
		expect(logic.getSelectedContent()).toEqual([{ id: 2, name: 'Beta' }])
	})

	it('handles single select, toggleDropdown, closeDropdown, and keyboard navigation', async () => {
		const dp = createDp()
		await dp.setData([{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }, { id: 3, name: 'Gamma' }])
		const emit = vi.fn()
		const logic = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			disabled: false
		}, emit as any)

		logic.toggleDropdown()
		expect(logic.isOptionsOpen.value).toBe(true)

		const focusBeforeClose = logic.focusRequestId.value
		logic.closeDropdown(true)
		expect(logic.isOptionsOpen.value).toBe(false)
		expect(logic.highlightedIndex.value).toBe(-1)
		expect(logic.focusRequestId.value).toBe(focusBeforeClose + 1)

		const mkEvent = (key: string) => ({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent)

		// ArrowDown opens dropdown and highlights first item (0)
		const openDown = mkEvent('ArrowDown')
		logic.onKeyDown(openDown)
		expect(openDown.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.isOptionsOpen.value).toBe(true)
		expect(logic.highlightedIndex.value).toBe(0)

		// ArrowDown moves to 1, ArrowUp moves back to 0, End moves to 2, Home moves to 0
		const stepDown = mkEvent('ArrowDown')
		logic.onKeyDown(stepDown)
		expect(stepDown.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.highlightedIndex.value).toBe(1)

		const stepUp = mkEvent('ArrowUp')
		logic.onKeyDown(stepUp)
		expect(stepUp.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.highlightedIndex.value).toBe(0)

		const endEv = mkEvent('End')
		logic.onKeyDown(endEv)
		expect(endEv.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.highlightedIndex.value).toBe(2)

		const homeEv = mkEvent('Home')
		logic.onKeyDown(homeEv)
		expect(homeEv.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.highlightedIndex.value).toBe(0)

		// Enter selects highlighted item (Alpha) and keeps dropdown open when closeOnSelect is false
		const enterEv = mkEvent('Enter')
		logic.onKeyDown(enterEv)
		expect(enterEv.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.isOptionsOpen.value).toBe(true)
		expect(logic.selectedItems.value).toEqual([{ id: 1, name: 'Alpha' }])
		expect(emit).toHaveBeenCalledWith('update:modelValue', { id: 1, name: 'Alpha' })

		// Escape closes dropdown, resets highlight, and requests focus restoration
		const focusBeforeEsc = logic.focusRequestId.value
		const escEv = mkEvent('Escape')
		logic.onKeyDown(escEv)
		expect(escEv.preventDefault).toHaveBeenCalledTimes(1)
		expect(logic.isOptionsOpen.value).toBe(false)
		expect(logic.highlightedIndex.value).toBe(-1)
		expect(logic.focusRequestId.value).toBe(focusBeforeEsc + 1)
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

		const downEv = { key: 'ArrowDown', preventDefault: vi.fn() } as unknown as KeyboardEvent
		logic.onKeyDown(downEv)
		expect(downEv.preventDefault).not.toHaveBeenCalled()
		expect(logic.isOptionsOpen.value).toBe(false)
		expect(logic.highlightedIndex.value).toBe(-1)
		expect(emit).not.toHaveBeenCalledWith('update:modelValue', expect.anything())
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
		expect(logic.selectedItems.value).toEqual([{ id: 2, name: 'Beta' }])
		expect(logic.getSelectedContent()).toEqual([{ id: 2, name: 'Beta' }])
		expect(logic.isSelected({ id: 2, name: 'Beta' })).toBe(true)

		// Non-matching object fallback preserves provided object
		const logicFallback = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'id',
			modelValue: { id: 99, name: 'Custom' }
		}, emit as any)
		expect(logicFallback.selectedItems.value).toEqual([{ id: 99, name: 'Custom' }])
		expect(logicFallback.getSelectedContent()).toEqual([{ id: 99, name: 'Custom' }])

		// Empty selection
		const logicEmpty = useKComboboxLogic({
			dataProvider: dp,
			labelField: 'name'
		}, emit as any)
		expect(logicEmpty.getSelectedContent()).toEqual([])
		expect(Boolean(logicEmpty.isSelected({ id: 1, name: 'Alpha' }))).toBe(false)
	})
})
