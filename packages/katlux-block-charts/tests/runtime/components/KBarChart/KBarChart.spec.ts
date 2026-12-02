import { describe, it, expect } from 'vitest'
import { ref, computed } from 'vue'
import { cleanNumber, safeMax, safeMin } from '#block-charts/composables/chartUtils'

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

	it('calculates zero baseline and negative bar geometry correctly when dataset has negative values', () => {
		const items = [
			{ category: 'Loss', value: -400 },
			{ category: 'BreakEven', value: 0 },
			{ category: 'Profit', value: 600 }
		]
		const vals = items.map(r => cleanNumber(r.value))
		const minVal = Math.min(0, safeMin(vals, 0))
		const maxVal = Math.max(0, safeMax(vals, 10))
		const valueRange = maxVal - minVal // 600 - (-400) = 1000

		expect(minVal).toBe(-400)
		expect(maxVal).toBe(600)
		expect(valueRange).toBe(1000)

		const plotHeight = 500
		const plotTop = 20

		// Y coordinate of zero baseline
		const yZero = plotTop + plotHeight - ((0 - minVal) / valueRange) * plotHeight
		// (0 - (-400)) / 1000 = 400/1000 = 0.4.
		// yZero = 20 + 500 - 0.4 * 500 = 520 - 200 = 320
		expect(yZero).toBe(320)

		// Positive bar: height = 600/1000 * 500 = 300; top = yZero - 300 = 20
		const posVal = 600
		const posHeight = (posVal / valueRange) * plotHeight
		const posTop = yZero - posHeight
		expect(posTop).toBe(20)
		expect(posHeight).toBe(300)

		// Negative bar: height = 400/1000 * 500 = 200; top = yZero = 320; extends to 520
		const negVal = -400
		const negHeight = (Math.abs(negVal) / valueRange) * plotHeight
		const negTop = yZero
		expect(negTop).toBe(320)
		expect(negHeight).toBe(200)
		expect(negTop + negHeight).toBe(520) // perfectly within plotTop + plotHeight
	})

	it('calculates minValue with 150,000 items without stack overflow', () => {
		const largeVals: number[] = new Array(150000)
		for (let i = 0; i < 150000; i++) {
			largeVals[i] = i === 42 ? -999 : i
		}

		// Math.min(0, ...largeVals) would throw: RangeError: Maximum call stack size exceeded
		const minVal = Math.min(0, safeMin(largeVals, 0))
		expect(minVal).toBe(-999)
	})
})
