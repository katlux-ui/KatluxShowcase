import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useChartAxes, parseValue } from '#block-charts/composables/useChartAxes'

describe('useChartAxes', () => {
	it('parseValue correctly handles numeric strings formatted with commas like "1, 200"', () => {
		expect(parseValue('1, 200')).toBe(1200)
		expect(parseValue('1,200')).toBe(1200)
		expect(parseValue(450)).toBe(450)
		expect(parseValue(null, 3)).toBe(3)
		expect(parseValue(undefined, 5)).toBe(5)
	})

	it('computes xMin, xMax, yMin, yMax with 150,000 items without stack overflow', () => {
		const largeItems = ref(new Array(150000).fill(null).map((_, i) => ({
			x: i,
			y: i % 100
		})))
		const xField = ref('x')
		const yField = ref('y')
		const width = ref(800)
		const height = ref(400)
		const scale = ref(1)
		const panOffset = ref({ x: 0, y: 0 })

		const axes = useChartAxes({
			items: largeItems,
			xField,
			yField,
			width,
			height,
			scale,
			panOffset
		})

		expect(() => axes.xMax.value).not.toThrow()
		expect(axes.xMin.value).toBe(0)
		expect(axes.xMax.value).toBe(149999)
		expect(axes.yMin.value).toBe(0)
		expect(axes.yMax.value).toBe(99)
	})

	it('implements logarithmic scaleMode when specified', () => {
		const items = ref([
			{ x: 0, y: 10 },
			{ x: 1, y: 100 },
			{ x: 2, y: 1000 }
		])
		const xField = ref('x')
		const yField = ref('y')
		const width = ref(500)
		const height = ref(500)
		const scale = ref(1)
		const panOffset = ref({ x: 0, y: 0 })

		const axesLog = useChartAxes({
			items,
			xField,
			yField,
			width,
			height,
			scale,
			panOffset,
			scaleMode: 'logarithmic'
		})

		// Log10(10)=1, Log10(100)=2, Log10(1000)=3.
		// Value 100 is logarithmically right in the middle of 10 and 1000!
		const y10 = axesLog.toY(10)
		const y100 = axesLog.toY(100)
		const y1000 = axesLog.toY(1000)

		// With log scale, distance(10, 100) should equal distance(100, 1000)
		const dist1 = Math.abs(y10 - y100)
		const dist2 = Math.abs(y100 - y1000)
		expect(Math.round(dist1)).toBe(Math.round(dist2))
	})
})
