import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKRangeSliderLogic } from '#toolkit/components/KRangeSlider/KRangeSlider.logic'

describe('useKRangeSliderLogic Unit Tests', () => {
	it('calculates min and max percentages for range slider', () => {
		const minModel = ref(20)
		const maxModel = ref(80)

		const { minPercent, maxPercent } = useKRangeSliderLogic({ min: 0, max: 100 }, minModel, maxModel)

		expect(minPercent.value).toBe(20)
		expect(maxPercent.value).toBe(80)
	})

	it('supports modelValue array tuple when minModel/maxModel are undefined', () => {
		const { currentMinValue, currentMaxValue, minPercent, maxPercent } = useKRangeSliderLogic(
			{ min: 0, max: 200, modelValue: [50, 150] },
			undefined,
			undefined
		)

		expect(currentMinValue.value).toBe(50)
		expect(currentMaxValue.value).toBe(150)
		expect(minPercent.value).toBe(25)
		expect(maxPercent.value).toBe(75)
	})
})
