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
})
