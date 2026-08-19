import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKRangeSliderLogic } from './KRangeSlider.logic'

describe('useKRangeSliderLogic Unit Tests', () => {
	it('calculates min and max percentages for range slider', () => {
		const minModel = ref(20)
		const maxModel = ref(80)

		const { minPercent, maxPercent } = useKRangeSliderLogic({ min: 0, max: 100 }, minModel, maxModel)

		expect(minPercent.value).toBe(20)
		expect(maxPercent.value).toBe(80)
	})
})
