import { describe, it, expect } from 'vitest'
import { useKTooltipLogic } from '#toolkit/components/KTooltip/KTooltip.logic'

describe('useKTooltipLogic Unit Tests', () => {
	it('toggles visibility and calculates fixed tooltip positioning style', () => {
		const props = {
			text: 'Helpful hint',
			position: 'top' as const,
			disabled: false,
		}

		const { visible, showTooltip, hideTooltip, wrapperRef, tooltipStyle } = useKTooltipLogic(props)

		wrapperRef.value = {
			getBoundingClientRect: () => ({
				top: 200,
				left: 100,
				width: 50,
				height: 20,
				bottom: 220,
				right: 150,
			}),
		} as any

		showTooltip()
		expect(visible.value).toBe(true)
		expect(tooltipStyle.value.top).toBe('200px')
		expect(tooltipStyle.value.left).toBe('125px')

		hideTooltip()
		expect(visible.value).toBe(false)
	})
})
