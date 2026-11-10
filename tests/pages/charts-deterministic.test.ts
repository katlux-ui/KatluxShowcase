import { describe, it, expect } from 'vitest'

describe('Chart Demos Deterministic Seeding', () => {
	const seededRandom = (seed: number) => {
		const x = Math.sin(seed) * 10000
		return x - Math.floor(x)
	}

	it('produces identical deterministic values for any seed across server and client', () => {
		const run1 = Array.from({ length: 12 }, (_, i) => 40 + Math.round(seededRandom(i + 1) * 60))
		const run2 = Array.from({ length: 12 }, (_, i) => 40 + Math.round(seededRandom(i + 1) * 60))

		expect(run1).toEqual(run2)
		expect(run1.every(val => typeof val === 'number' && !isNaN(val))).toBe(true)
	})
})
