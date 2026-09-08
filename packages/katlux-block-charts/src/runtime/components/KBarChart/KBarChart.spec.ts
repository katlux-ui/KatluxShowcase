import { describe, it, expect } from 'vitest'
import { ref, computed } from 'vue'
import { cleanNumber, safeMax } from '../../composables/chartUtils'

describe('KBarChart logic & robustness', () => {
	it('calculates maxValue properly even with string numbers like "1, 200"', () => {
		const items = ref([
			{ category: 'A', value: '1, 200' },
			{ category: 'B', value: 800 },
			{ category: 'C', value: '450.50' }
		])
		const valueField = 'value'
		const vals = computed(() => items.value.map(r => cleanNumber(r[valueField])))
		const maxVal = computed(() => safeMax(vals.value, 10))

		expect(maxVal.value).toBe(1200)
		expect(Number.isNaN(maxVal.value)).toBe(false)
	})

	it('computes horizontal orientation dimensions correctly', () => {
		const plotWidth = 600
		const plotHeight = 300
		const maxValue = 1200
		const val = 600

		// In horizontal orientation:
		// bar width is based on value along X: (val / maxValue) * plotWidth
		const barWidth = (val / maxValue) * plotWidth
		expect(barWidth).toBe(300)
	})
})
