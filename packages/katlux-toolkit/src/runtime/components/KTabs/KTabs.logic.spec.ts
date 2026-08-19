import { describe, it, expect } from 'vitest'
import { useKTabsLogic } from './KTabs.logic'

describe('useKTabsLogic Unit Tests', () => {
	it('toggles tab active index correctly', () => {
		const { toggleItem, isOpen } = useKTabsLogic()

		toggleItem(0)
		expect(isOpen(0)).toBe(true)
		expect(isOpen(1)).toBe(false)

		toggleItem(1)
		expect(isOpen(0)).toBe(false)
		expect(isOpen(1)).toBe(true)
	})
})
