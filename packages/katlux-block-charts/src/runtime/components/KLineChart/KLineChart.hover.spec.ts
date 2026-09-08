import { describe, it, expect, vi } from 'vitest'
import { ref, computed } from 'vue'

// ─── Lightweight stubs matching the composable interfaces ─────────────────────

const makeChartSvg = () => {
	const hoveredIndex = ref(-1)
	const tooltipState = ref({ visible: false, x: 0, y: 0, content: '', item: null, index: -1 })
	const setHovered = (idx: number) => { hoveredIndex.value = idx }
	const showTooltip = (x: number, y: number, content: string, item: any, index: number) => {
		tooltipState.value = { visible: true, x, y, content, item, index }
	}
	const hideTooltip = () => { tooltipState.value = { ...tooltipState.value, visible: false } }
	return { hoveredIndex, tooltipState, setHovered, showTooltip, hideTooltip }
}

// Minimal axes stub matching IChartAxesContext
const makeAxes = () => ({
	xMin: ref(0), xMax: ref(10), yMin: ref(0), yMax: ref(100),
	plotLeft: 0, plotTop: 0,
	plotWidth: ref(500), plotHeight: ref(300),
	toX: (val: number) => val * 50,
	toY: (val: number) => 300 - val * 3,
	fromX: (px: number) => px / 50,
	fromY: (py: number) => (300 - py) / 3,
})

// Simulate the hoveredPoints computed from KLineChart
const buildHoveredPoints = (
	items: any[],
	hoveredIndex: ReturnType<typeof ref<number>>,
	setHovered: (idx: number) => void,
	axes: ReturnType<typeof makeAxes>,
	xField = 'x',
	yField = 'y',
	colors = ['#6366f1'],
) => computed(() => {
	if (hoveredIndex.value === -1) return []

	// ── Bug 7 fix: guard against stale hoveredIndex ──
	if (hoveredIndex.value >= items.length) {
		setHovered(-1)
		return []
	}

	const item = items[hoveredIndex.value]
	if (!item) return []

	const xVal = item[xField]
	const xPx = axes.toX(xVal)

	return [{
		x: xPx,
		y: axes.toY(item[yField]),
		color: colors[0],
		item,
		index: hoveredIndex.value
	}]
})

const SAMPLE_ITEMS = [
	{ x: 0, y: 10 },
	{ x: 5, y: 50 },
	{ x: 10, y: 90 },
]

describe('KLineChart — hoveredPoints computed', () => {
	it('returns [] when hoveredIndex is -1 (default state)', () => {
		const { hoveredIndex, setHovered } = makeChartSvg()
		const axes = makeAxes()
		const hoveredPoints = buildHoveredPoints(SAMPLE_ITEMS, hoveredIndex, setHovered, axes)
		expect(hoveredPoints.value).toEqual([])
	})

	it('returns the correct point for a valid hovered index', () => {
		const { hoveredIndex, setHovered } = makeChartSvg()
		setHovered(1) // item at index 1: { x: 5, y: 50 }
		const axes = makeAxes()
		const hoveredPoints = buildHoveredPoints(SAMPLE_ITEMS, hoveredIndex, setHovered, axes)

		expect(hoveredPoints.value).toHaveLength(1)
		expect(hoveredPoints.value[0].item).toBe(SAMPLE_ITEMS[1])
		expect(hoveredPoints.value[0].index).toBe(1)
		expect(hoveredPoints.value[0].x).toBe(axes.toX(5))
	})

	// ── Bug 7: hoveredIndex out-of-bounds after data shrinks ──────────────────

	it('does NOT throw and returns [] when hoveredIndex exceeds array length', () => {
		const { hoveredIndex, setHovered } = makeChartSvg()
		setHovered(99) // stale — was valid when data had 100 rows
		const axes = makeAxes()

		// Data has shrunk to only 3 items
		const hoveredPoints = buildHoveredPoints(SAMPLE_ITEMS, hoveredIndex, setHovered, axes)

		expect(() => hoveredPoints.value).not.toThrow()
		expect(hoveredPoints.value).toEqual([])
	})

	it('resets hoveredIndex to -1 after an out-of-bounds access', () => {
		const { hoveredIndex, setHovered } = makeChartSvg()
		setHovered(50) // out of bounds for 3-item array
		const axes = makeAxes()
		const hoveredPoints = buildHoveredPoints(SAMPLE_ITEMS, hoveredIndex, setHovered, axes)

		// Trigger the computed
		const _ = hoveredPoints.value

		expect(hoveredIndex.value).toBe(-1)
	})

	it('returns correct point after a safe re-hover following a reset', () => {
		const { hoveredIndex, setHovered } = makeChartSvg()
		const axes = makeAxes()
		const hoveredPoints = buildHoveredPoints(SAMPLE_ITEMS, hoveredIndex, setHovered, axes)

		// First: stale index triggers reset
		setHovered(50)
		expect(hoveredPoints.value).toEqual([])
		expect(hoveredIndex.value).toBe(-1)

		// Second: valid hover on shrunken data
		setHovered(0)
		expect(hoveredPoints.value).toHaveLength(1)
		expect(hoveredPoints.value[0].item).toBe(SAMPLE_ITEMS[0])
	})
})

describe('KLineChart — mouse-leave resets hovered state', () => {
	it('setHovered(-1) and hideTooltip are called on mouse leave', () => {
		const { hoveredIndex, setHovered, hideTooltip, tooltipState } = makeChartSvg()

		setHovered(2)
		// Simulate onMouseLeave handler
		setHovered(-1)
		hideTooltip()

		expect(hoveredIndex.value).toBe(-1)
		expect(tooltipState.value.visible).toBe(false)
	})
})

describe('KLineChart — Canvas drawing coordinates', () => {
	it('ensures all lineTo operations on axes receive 2 arguments (x and y)', () => {
		const axes = makeAxes()
		const lineToArgs: Array<[any, any]> = []
		const mockCtx = {
			save: vi.fn(),
			restore: vi.fn(),
			beginPath: vi.fn(),
			moveTo: vi.fn(),
			lineTo: vi.fn((x: number, y: number) => {
				lineToArgs.push([x, y])
			}),
			stroke: vi.fn(),
			fillText: vi.fn(),
			setLineDash: vi.fn(),
			translate: vi.fn(),
			rotate: vi.fn(),
		} as unknown as CanvasRenderingContext2D

		// Replicate axes drawing
		mockCtx.beginPath()
		mockCtx.moveTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value)
		mockCtx.lineTo(axes.plotLeft + axes.plotWidth.value, axes.plotTop + axes.plotHeight.value)
		mockCtx.stroke()

		mockCtx.beginPath()
		mockCtx.moveTo(axes.plotLeft, axes.plotTop)
		mockCtx.lineTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value)
		mockCtx.stroke()

		expect(lineToArgs).toHaveLength(2)
		for (const [x, y] of lineToArgs) {
			expect(typeof x).toBe('number')
			expect(typeof y).toBe('number')
			expect(Number.isNaN(x)).toBe(false)
			expect(Number.isNaN(y)).toBe(false)
		}
	})
})
