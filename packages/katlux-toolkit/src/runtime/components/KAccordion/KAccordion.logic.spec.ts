import { describe, it, expect } from 'vitest'
import { useKAccordionLogic } from './KAccordion.logic'

describe('useKAccordionLogic Unit Tests', () => {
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
})
