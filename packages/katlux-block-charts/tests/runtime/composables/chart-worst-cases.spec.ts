import { describe, it, expect } from 'vitest'
import { cleanNumber, safeMin, safeMax } from '#block-charts/composables/chartUtils'
import { useChartAxes } from '#block-charts/composables/useChartAxes'
import { ref } from 'vue'

describe('Charts Engine — Robustness & Worst Cases (TASK-010)', () => {
	describe('Numerical Sanitization & Extremes', () => {
		it('handles NaN, Infinity, -Infinity, null, and undefined safely', () => {
			expect(cleanNumber(NaN, 0)).toBe(0)
			expect(cleanNumber(Infinity, 0)).toBe(0)
			expect(cleanNumber(-Infinity, -1)).toBe(-1)
			expect(cleanNumber(null, 42)).toBe(42)
			expect(cleanNumber(undefined, 100)).toBe(100)
			expect(cleanNumber('invalid_string', 0)).toBe(0)
		})

		it('safeMin and safeMax handle empty arrays without -Infinity or Infinity leak', () => {
			expect(safeMin([], 0)).toBe(0)
			expect(safeMax([], 100)).toBe(100)
			expect(safeMin([NaN as any, null as any], 0)).toBe(0)
		})
	})

	describe('Axis Scaling Worst Cases: Flat Zero-Variance & All-Negative Datasets', () => {
		it('prevents division by zero on flat zero-variance datasets (all identical values)', () => {
			const flatItems = ref([
				{ x: 0, y: 50 },
				{ x: 1, y: 50 },
				{ x: 2, y: 50 }
			])

			const axes = useChartAxes({
				items: flatItems,
				xField: ref('x'),
				yField: ref('y'),
				width: ref(600),
				height: ref(300),
				scale: ref(1),
				panOffset: ref({ x: 0, y: 0 })
			})

			expect(Number.isFinite(axes.yMin.value)).toBe(true)
			expect(Number.isFinite(axes.yMax.value)).toBe(true)
			expect(axes.yMax.value).toBeGreaterThanOrEqual(axes.yMin.value)

			// toY must produce a finite number without dividing by zero
			const pixel = axes.toY(50)
			expect(Number.isFinite(pixel)).toBe(true)
		})

		it('handles all-negative datasets without clipping or negative-height crashes', () => {
			const negativeItems = ref([
				{ x: 0, y: -100 },
				{ x: 1, y: -500 },
				{ x: 2, y: -250 }
			])

			const axes = useChartAxes({
				items: negativeItems,
				xField: ref('x'),
				yField: ref('y'),
				width: ref(600),
				height: ref(400),
				scale: ref(1),
				panOffset: ref({ x: 0, y: 0 })
			})

			expect(axes.yMin.value).toBeLessThanOrEqual(-500)
			expect(Number.isFinite(axes.toY(-100))).toBe(true)
			expect(Number.isFinite(axes.toY(-500))).toBe(true)
		})

		it('handles 0x0 container dimensions without NaN or division-by-zero errors', () => {
			const items = ref([
				{ x: 0, y: 10 },
				{ x: 1, y: 20 }
			])

			const axes = useChartAxes({
				items,
				xField: ref('x'),
				yField: ref('y'),
				width: ref(0),
				height: ref(0),
				scale: ref(1),
				panOffset: ref({ x: 0, y: 0 })
			})

			const pixel = axes.toY(15)
			expect(Number.isFinite(pixel)).toBe(true)
		})
	})
})
