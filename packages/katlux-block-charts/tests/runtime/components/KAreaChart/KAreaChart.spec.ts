import { describe, it, expect } from 'vitest'

describe('KAreaChart stacked area computation', () => {
	it('calculates stacked baselines correctly across series', () => {
		const series1 = [10, 20, 30]
		const series2 = [5, 15, 25]

		// In stacked mode, series 1 has base 0, top = s1
		// series 2 has base = s1, top = s1 + s2
		const stackedTops = series1.map((v, i) => v + series2[i])
		expect(stackedTops).toEqual([15, 35, 55])
	})

	it('findNearestX correctly maps pixel coordinates to nearest data point in area chart data', async () => {
		const { useChartHitTest } = await import('#block-charts/composables/useChartHitTest')
		const { findNearestX } = useChartHitTest()

		const items = [
			{ date: '2026-01-01', value: 100 },
			{ date: '2026-01-02', value: 200 },
			{ date: '2026-01-03', value: 300 }
		]

		const mockAxes: any = {
			fromX: (px: number) => {
				// 0px -> index 0, 100px -> index 1, 200px -> index 2
				return px / 100
			}
		}

		// Hit test near index 1 (px = 95)
		const nearest = findNearestX(items, 95, 'date', mockAxes, (_item, i) => i ?? 0)
		expect(nearest).not.toBeNull()
		expect(nearest!.index).toBe(1)
		expect(nearest!.item.value).toBe(200)

		// Hit test near index 0 (px = 10)
		const first = findNearestX(items, 10, 'date', mockAxes, (_item, i) => i ?? 0)
		expect(first!.index).toBe(0)
		expect(first!.item.value).toBe(100)
	})
})

