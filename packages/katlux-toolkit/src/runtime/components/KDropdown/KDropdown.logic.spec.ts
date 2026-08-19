import { describe, it, expect, vi } from 'vitest'
import { useKDropdownLogic } from './KDropdown.logic'

describe('useKDropdownLogic Unit Tests', () => {
	it('emits update:isOpen false on clickoutside', () => {
		const emit = vi.fn()
		const { clickoutside, open } = useKDropdownLogic({ isOpen: true, fullWidth: false }, emit)

		clickoutside()
		expect(open.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:isOpen', false)
	})

	it('calculates bounding rect from anchor element', () => {
		const emit = vi.fn()
		const mockAnchor = {
			getBoundingClientRect: () => ({
				top: 100,
				bottom: 140,
				left: 50,
				right: 150,
				width: 100,
				height: 40,
			}),
		} as any

		const { updatePosition, dropdownRect } = useKDropdownLogic(
			{ isOpen: false, fullWidth: false, anchorEl: mockAnchor },
			emit
		)

		updatePosition()

		expect(dropdownRect.value.width).toBe(100)
		expect(dropdownRect.value.top).toBe(140)
	})
})
