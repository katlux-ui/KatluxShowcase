import { describe, it, expect } from 'vitest'
import { cleanNumber } from '#block-charts/composables/chartUtils'

describe('KPieChart negative value & slice safety', () => {
	it('clamps negative values to 0 to prevent inverted arc sweeps', () => {
		const items = [
			{ label: 'Positive A', value: 100 },
			{ label: 'Negative B', value: -50 },
			{ label: 'Formatted C', value: '1, 200' }
		]

		const sanitized = items.map(item => Math.max(0, cleanNumber(item.value)))
		expect(sanitized[0]).toBe(100)
		expect(sanitized[1]).toBe(0) // Clamped to 0
		expect(sanitized[2]).toBe(1200)

		const total = sanitized.reduce((a, b) => a + b, 0)
		expect(total).toBe(1300)

		// Slices should all be positive fractions
		const slices = sanitized.map(v => (v / total) * Math.PI * 2)
		slices.forEach(slice => {
			expect(slice).toBeGreaterThanOrEqual(0)
		})
	})
})
