import { describe, it, expect, vi } from 'vitest'
import { reactive } from 'vue'
import { useKTabsLogic } from './KTabs.logic'

describe('KTabs.logic — branch coverage', () => {
	it('handles toggleItem, isOpen, and onTabKeyDown across ArrowRight, ArrowLeft, Home, End, and default', () => {
		const emit = vi.fn()
		const props = reactive<any>({ modelValue: 0 })
		const logic = useKTabsLogic(props, emit)

		logic.items.value.push({ title: 'Tab 1', value: 't1' }, { title: 'Tab 2', value: 't2' }, { title: 'Tab 3', value: 't3' })
		expect(logic.isOpen(0)).toBe(true)

		logic.toggleItem(1)
		expect(emit).toHaveBeenCalledWith('update:modelValue', 't2')

		const makeKey = (key: string) => ({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent)
		expect(logic.onTabKeyDown(makeKey('ArrowRight'), 0)).toBe(1)
		expect(logic.onTabKeyDown(makeKey('ArrowLeft'), 0)).toBe(2)
		expect(logic.onTabKeyDown(makeKey('Home'), 2)).toBe(0)
		expect(logic.onTabKeyDown(makeKey('End'), 0)).toBe(2)
		expect(logic.onTabKeyDown(makeKey('Enter'), 0)).toBeUndefined()
	})
})

