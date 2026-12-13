import { describe, it, expect, vi } from 'vitest'
import { useKTabsLogic } from '#toolkit/components/KTabs/KTabs.logic'
import { reactive } from 'vue'

describe('useKTabsLogic', () => {
  describe('useKTabsLogic - WAI-ARIA Keyboard Navigation', () => {
  	const createKeydownEvent = (key: string) => ({
  		key,
  		preventDefault: vi.fn(),
  	} as unknown as KeyboardEvent)

  	it('navigates with ArrowRight and ArrowLeft with cyclic wrapping', () => {
  		const emit = vi.fn()
  		const logic = useKTabsLogic({}, emit)

  		// Register 3 mock tabs
  		logic.items.value.push({ title: 'Tab 1', value: 'tab1' })
  		logic.items.value.push({ title: 'Tab 2', value: 'tab2' })
  		logic.items.value.push({ title: 'Tab 3', value: 'tab3' })

  		// Start at Tab 0
  		logic.toggleItem(0)
  		expect(logic.isOpen(0)).toBe(true)

  		// ArrowRight from index 0 -> index 1
  		const eventRight1 = createKeydownEvent('ArrowRight')
  		const nextIdx1 = logic.onTabKeyDown(eventRight1, 0)
  		expect(eventRight1.preventDefault).toHaveBeenCalled()
  		expect(nextIdx1).toBe(1)
  		expect(logic.isOpen(1)).toBe(true)

  		// ArrowRight from index 1 -> index 2
  		const eventRight2 = createKeydownEvent('ArrowRight')
  		const nextIdx2 = logic.onTabKeyDown(eventRight2, 1)
  		expect(nextIdx2).toBe(2)
  		expect(logic.isOpen(2)).toBe(true)

  		// ArrowRight from index 2 -> cyclic wrap to index 0
  		const eventRight3 = createKeydownEvent('ArrowRight')
  		const nextIdx3 = logic.onTabKeyDown(eventRight3, 2)
  		expect(nextIdx3).toBe(0)
  		expect(logic.isOpen(0)).toBe(true)

  		// ArrowLeft from index 0 -> cyclic wrap backwards to index 2
  		const eventLeft1 = createKeydownEvent('ArrowLeft')
  		const prevIdx1 = logic.onTabKeyDown(eventLeft1, 0)
  		expect(eventLeft1.preventDefault).toHaveBeenCalled()
  		expect(prevIdx1).toBe(2)
  		expect(logic.isOpen(2)).toBe(true)

  		// ArrowLeft from index 2 -> index 1
  		const eventLeft2 = createKeydownEvent('ArrowLeft')
  		const prevIdx2 = logic.onTabKeyDown(eventLeft2, 2)
  		expect(prevIdx2).toBe(1)
  		expect(logic.isOpen(1)).toBe(true)
  	})

  	it('jumps to first and last tab on Home and End keys', () => {
  		const emit = vi.fn()
  		const logic = useKTabsLogic({}, emit)

  		logic.items.value.push({ title: 'Tab 1' })
  		logic.items.value.push({ title: 'Tab 2' })
  		logic.items.value.push({ title: 'Tab 3' })

  		logic.toggleItem(1)
  		expect(logic.isOpen(1)).toBe(true)

  		// Home key -> jumps to index 0
  		const eventHome = createKeydownEvent('Home')
  		const homeIdx = logic.onTabKeyDown(eventHome, 1)
  		expect(eventHome.preventDefault).toHaveBeenCalled()
  		expect(homeIdx).toBe(0)
  		expect(logic.isOpen(0)).toBe(true)

  		// End key -> jumps to index 2
  		const eventEnd = createKeydownEvent('End')
  		const endIdx = logic.onTabKeyDown(eventEnd, 0)
  		expect(eventEnd.preventDefault).toHaveBeenCalled()
  		expect(endIdx).toBe(2)
  		expect(logic.isOpen(2)).toBe(true)
  	})

  	it('does not trigger on unrelated keys or when total <= 1', () => {
  		const emit = vi.fn()
  		const logic = useKTabsLogic({}, emit)

  		logic.items.value.push({ title: 'Tab 1' })

  		const event = createKeydownEvent('ArrowRight')
  		const res = logic.onTabKeyDown(event, 0)
  		expect(res).toBeUndefined()
  		expect(event.preventDefault).not.toHaveBeenCalled()
  	})
  })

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
})
