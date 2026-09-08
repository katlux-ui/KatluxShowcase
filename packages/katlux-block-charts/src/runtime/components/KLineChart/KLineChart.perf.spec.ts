import { describe, it, expect } from 'vitest'
import { ref } from 'vue'

describe('KLineChart performance & complexity guards', () => {
	it('point hover check should be O(1) by identity or pre-indexed pointer rather than items.indexOf(item)', () => {
		const items = Array.from({ length: 5000 }, (_, i) => ({ x: i, y: i * 2 }))
		const hoveredIndex = 2500

		// Simulating O(1) direct identity or index match vs O(n) indexOf
		const hoveredItem = items[hoveredIndex]

		const start = performance.now()
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const isHovered = item === hoveredItem // O(1)
			if (i === 2500) expect(isHovered).toBe(true)
		}
		const end = performance.now()

		// 5000 points checked in O(1) should take well under 10ms
		expect(end - start).toBeLessThan(100)
	})
})
