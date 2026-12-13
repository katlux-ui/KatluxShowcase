import { describe, it, expect } from 'vitest'
import { useKAccordionLogic } from '#toolkit/components/KAccordion/KAccordion.logic'

describe('useKAccordionLogic Unit Tests & Edge Cases', () => {
	it('handles single open accordion item toggling', () => {
		const { toggleItem, isOpen } = useKAccordionLogic({ multiOpen: false })

		toggleItem('item-1')
		expect(isOpen('item-1')).toBe(true)

		toggleItem('item-2')
		expect(isOpen('item-1')).toBe(false)
		expect(isOpen('item-2')).toBe(true)
	})

	it('handles multi-open accordion item toggling', () => {
		const { toggleItem, isOpen } = useKAccordionLogic({ multiOpen: true })

		toggleItem('item-1')
		toggleItem('item-2')

		expect(isOpen('item-1')).toBe(true)
		expect(isOpen('item-2')).toBe(true)

		toggleItem('item-1')
		expect(isOpen('item-1')).toBe(false)
		expect(isOpen('item-2')).toBe(true)
	})

	it('edge case: closing an already open item in single mode sets state to empty', () => {
		const { toggleItem, isOpen } = useKAccordionLogic({ multiOpen: false })

		toggleItem('item-1')
		expect(isOpen('item-1')).toBe(true)

		toggleItem('item-1') // Toggle off
		expect(isOpen('item-1')).toBe(false)
	})

	it('initializes from modelValue and emits update:modelValue on toggle', () => {
		const emitted: Array<{ event: string; val: any }> = []
		const emit = (event: any, val: any) => {
			emitted.push({ event, val })
		}

		const { toggleItem, isOpen } = useKAccordionLogic({ modelValue: 'item-1' }, emit as any)
		expect(isOpen('item-1')).toBe(true)

		toggleItem('item-2')
		expect(isOpen('item-1')).toBe(false)
		expect(isOpen('item-2')).toBe(true)
		expect(emitted).toContainEqual({ event: 'update:modelValue', val: 'item-2' })
		expect(emitted).toContainEqual({ event: 'change', val: 'item-2' })
	})

	it('supports array modelValue in multiOpen mode', () => {
		const emitted: Array<{ event: string; val: any }> = []
		const emit = (event: any, val: any) => {
			emitted.push({ event, val })
		}

		const { toggleItem, isOpen } = useKAccordionLogic({ multiOpen: true, modelValue: ['item-1'] }, emit as any)
		expect(isOpen('item-1')).toBe(true)

		toggleItem('item-2')
		expect(isOpen('item-1')).toBe(true)
		expect(isOpen('item-2')).toBe(true)
		expect(emitted).toContainEqual({ event: 'update:modelValue', val: ['item-1', 'item-2'] })
	})
})
