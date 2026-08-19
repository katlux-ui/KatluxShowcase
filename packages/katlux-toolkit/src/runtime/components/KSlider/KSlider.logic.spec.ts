import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKSliderLogic } from './KSlider.logic'

describe('useKSliderLogic Unit Tests', () => {
	it('clamps slider value within min/max bounds and calculates percentage', () => {
		const val = ref(150)
		const { currentValue, valuePercent } = useKSliderLogic({ min: 0, max: 100 }, val)

		// Clamped to max 100
		expect(currentValue.value).toBe(100)
		expect(valuePercent.value).toBe(100)

		val.value = 50
		expect(currentValue.value).toBe(50)
		expect(valuePercent.value).toBe(50)
	})
})
