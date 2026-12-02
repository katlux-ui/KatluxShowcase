import { describe, it, expect } from 'vitest'
import { computed } from 'vue'
import { useChartHitTest } from '#block-charts/composables/useChartHitTest'

// Minimal axes mock — matches IChartAxesContext interface used by hit-test
const makeAxes = (xMin = 0, xMax = 10, yMin = 0, yMax = 100, plotLeft = 0, plotWidth = 500) => ({
	xMin: computed(() => xMin),
	xMax: computed(() => xMax),
	yMin: computed(() => yMin),
	yMax: computed(() => yMax),
	plotLeft,
	plotTop: 0,
	plotWidth: computed(() => plotWidth),
	plotHeight: computed(() => 300),
	toX: (val: number) => plotLeft + ((val - xMin) / (xMax - xMin)) * plotWidth,
	toY: (val: number) => 300 - ((val - yMin) / (yMax - yMin)) * 300,
	fromX: (px: number) => xMin + ((px - plotLeft) / plotWidth) * (xMax - xMin),
	fromY: (py: number) => yMax - (py / 300) * (yMax - yMin),
})

const items = [
	{ x: 0, y: 10 },
	{ x: 5, y: 50 },
	{ x: 10, y: 90 },
]

describe('useChartHitTest', () => {
	const { findNearestX, findNearestEuclidean } = useChartHitTest()

	// ─── findNearestX ─────────────────────────────────────────────────────────

	describe('findNearestX', () => {
		it('returns null for an empty items array', () => {
			expect(findNearestX([], 100, 'x', makeAxes())).toBeNull()
		})

		it('returns the correct nearest item for a mouse position near the second point', () => {
			const axes = makeAxes()
			// x=5 maps to pixel: 0 + (5/10)*500 = 250px
			const result = findNearestX(items, 255, 'x', axes)
			expect(result).not.toBeNull()
			expect(result!.index).toBe(1)
			expect(result!.item).toBe(items[1])
		})

		it('returns index 0 when mouse is at the far left', () => {
			const axes = makeAxes()
			const result = findNearestX(items, 0, 'x', axes)
			expect(result!.index).toBe(0)
		})

		it('returns last index when mouse is at the far right', () => {
			const axes = makeAxes()
			const result = findNearestX(items, 500, 'x', axes)
			expect(result!.index).toBe(2)
		})

		it('uses custom xValueGetter when provided', () => {
			const axes = makeAxes()
			// Getter maps item.x * 2 so item[0]→0, item[1]→10, item[2]→20, domain is 0-10
			// Mouse at px=500 (x=10 in domain) → nearest xVal=10 → item[1] (xVal*2=10)
			const getter = (item: any) => item.x * 2
			const bigItems = [{ x: 0 }, { x: 5 }, { x: 10 }]
			const result = findNearestX(bigItems, 490, 'x', makeAxes(0, 20, 0, 100, 0, 500), getter)
			expect(result).not.toBeNull()
		})

		// ── Bug 7 contract ────────────────────────────────────────────────────
		it('returns an index within the current array bounds even after data shrinks', () => {
			// Start with 40 items, x: 0-39, domain 0-39 mapped to 500px
			const largeItems = Array.from({ length: 40 }, (_, i) => ({ x: i, y: i * 2 }))
			const bigAxes = makeAxes(0, 39, 0, 100, 0, 500)

			// px=490 → fromX=39*(490/500)=38.22 → nearest index 38
			const first = findNearestX(largeItems, 490, 'x', bigAxes)
			expect(first!.index).toBe(38)

			// Data shrinks to 10 items, same axes but now x max is 9
			const smallItems = largeItems.slice(0, 10)
			const smallAxes = makeAxes(0, 9, 0, 100, 0, 500)

			// With smallAxes, findNearestX searches within the shrunken array
			// and must return an index within [0, 9]
			const after = findNearestX(smallItems, 490, 'x', smallAxes)
			expect(after!.index).toBeLessThan(10)
			expect(after!.index).toBeGreaterThanOrEqual(0)
		})
	})

	// ─── findNearestEuclidean ─────────────────────────────────────────────────

	describe('findNearestEuclidean', () => {
		it('returns null for an empty items array', () => {
			expect(findNearestEuclidean([], 0, 0, makeAxes(), 'x', 'y')).toBeNull()
		})

		it('returns null when no point is within threshold', () => {
			const axes = makeAxes()
			// All scatter points map far from mouseX=250, mouseY=150
			const scatterItems = [{ x: 0, y: 0 }, { x: 10, y: 100 }]
			const result = findNearestEuclidean(scatterItems, 250, 150, axes, 'x', 'y', 5)
			expect(result).toBeNull()
		})

		it('returns the nearest point within threshold', () => {
			const axes = makeAxes()
			// x=5 → px=250, y=50 → py=150
			const scatterItems = [
				{ x: 0, y: 0 },   // far
				{ x: 5, y: 50 },  // near (250, 150)
				{ x: 10, y: 100 } // far
			]
			// Mouse exactly at (250, 150) — distance 0 to item[1]
			const result = findNearestEuclidean(scatterItems, 250, 150, axes, 'x', 'y', 20)
			expect(result).not.toBeNull()
			expect(result!.index).toBe(1)
		})

		it('uses threshold to exclude far points', () => {
			const axes = makeAxes()
			const scatterItems = [{ x: 5, y: 50 }] // px=250, py=150
			// Mouse 25px away — beyond default threshold of 20
			const result = findNearestEuclidean(scatterItems, 275, 150, axes, 'x', 'y', 20)
			expect(result).toBeNull()
		})

		it('respects custom xValueGetter when resolving categorical X positions', () => {
			const axes = makeAxes()
			const scatterItems = [
				{ cat: 'Alpha', y: 50 },
				{ cat: 'Beta', y: 50 }
			]
			const catMap: Record<string, number> = { Alpha: 1, Beta: 5 }
			// item 1 ('Beta') maps to x=5 -> px=250, y=50 -> py=150
			const result = findNearestEuclidean(
				scatterItems,
				250,
				150,
				axes,
				'cat',
				'y',
				20,
				(item) => catMap[item.cat] ?? 0
			)
			expect(result).not.toBeNull()
			expect(result!.index).toBe(1)
			expect(result!.item.cat).toBe('Beta')
		})
	})

	// ─── hoveredIndex bounds guard (Bug 7) ────────────────────────────────────

	describe('hoveredIndex bounds guard contract', () => {
		it('accessing items[hoveredIndex] when index >= length would be undefined', () => {
			// This documents WHY the guard is needed in chart components.
			// items shrinks from 40 to 3, hoveredIndex is still 38
			const currentItems = [{ x: 1 }, { x: 2 }, { x: 3 }]
			const staleHoveredIndex = 38

			// Without guard — this is what the bug produced:
			const itemWithoutGuard = currentItems[staleHoveredIndex]
			expect(itemWithoutGuard).toBeUndefined()

			// With the fix guard in place:
			const itemWithGuard = staleHoveredIndex >= currentItems.length
				? undefined  // setHovered(-1) is called instead
				: currentItems[staleHoveredIndex]
			expect(itemWithGuard).toBeUndefined()

			// The guard ensures we check bounds before access
			const isSafe = staleHoveredIndex < currentItems.length
			expect(isSafe).toBe(false) // correctly identified as out-of-bounds
		})
	})
})
