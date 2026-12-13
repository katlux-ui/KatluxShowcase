import { describe, it, expect, vi } from 'vitest'
import { useKDropdownLogic } from '#toolkit/components/KDropdown/KDropdown.logic'
import { reactive, nextTick } from 'vue'

describe('useKDropdownLogic', () => {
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

  describe('KDropdown.logic — branch coverage', () => {
  	const makeAnchor = (rect: Partial<DOMRect>) => ({
  		getBoundingClientRect: () => ({
  			top: 100,
  			bottom: 130,
  			left: 100,
  			right: 200,
  			width: 100,
  			height: 30,
  			x: 100,
  			y: 100,
  			toJSON: () => {},
  			...rect,
  		}),
  	})

  	it('resolves directions and alignments across all variants and handles clickoutside', async () => {
  		Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true })
  		Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true })

  		const emit = vi.fn()
  		const props = reactive<any>({
  			isOpen: true,
  			fullWidth: false,
  			anchorEl: makeAnchor({ top: 100, bottom: 130, left: 100, right: 200 }),
  			direction: 'auto',
  			align: 'left',
  			maxHeight: 250,
  		})

  		const logic = useKDropdownLogic(props, emit)
  		await nextTick()
  		expect(logic.open.value).toBe(true)
  		expect(logic.dropdownRect.value.resolvedDirection).toBe('bottom')
  		expect(logic.dropdownRect.value.resolvedAlign).toBe('left')

  		// Force top when more space above
  		props.anchorEl = makeAnchor({ top: 700, bottom: 730, left: 950, right: 990 })
  		props.direction = 'top'
  		props.align = 'right'
  		logic.updatePosition()
  		expect(logic.dropdownRect.value.resolvedDirection).toBe('top')
  		expect(logic.dropdownRect.value.resolvedAlign).toBe('right')

  		// Force right and left with top/bottom align
  		props.anchorEl = makeAnchor({ top: 50, bottom: 80, left: 50, right: 100 })
  		props.direction = 'right'
  		props.align = 'top'
  		logic.updatePosition()
  		expect(logic.dropdownRect.value.resolvedDirection).toBe('right')
  		expect(logic.dropdownRect.value.resolvedAlign).toBe('top')

  		props.anchorEl = makeAnchor({ top: 700, bottom: 730, left: 900, right: 950 })
  		props.direction = 'left'
  		props.align = 'bottom'
  		logic.updatePosition()
  		expect(logic.dropdownRect.value.resolvedDirection).toBe('left')
  		expect(logic.dropdownRect.value.resolvedAlign).toBe('bottom')

  		// clickoutside closes and emits
  		logic.clickoutside()
  		expect(logic.open.value).toBe(false)
  		expect(emit).toHaveBeenCalledWith('update:isOpen', false)
  	})
  })
})
