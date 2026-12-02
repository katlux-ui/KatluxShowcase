import { describe, it, expect, vi, afterEach } from 'vitest'
import { useChartCanvas } from '#block-charts/composables/useChartCanvas'

// Build a minimal canvas mock
const makeCanvasMock = (rectWidth = 800, rectHeight = 400) => {
	const ctx2d: Partial<CanvasRenderingContext2D> = {
		scale: vi.fn(),
		clearRect: vi.fn(),
		fillRect: vi.fn(),
	}

	const canvas = {
		width: 0,
		height: 0,
		clientWidth: rectWidth,
		clientHeight: rectHeight,
		getContext: vi.fn(() => ctx2d),
		getBoundingClientRect: vi.fn(() => ({
			width: rectWidth,
			height: rectHeight,
			top: 0, left: 0, right: rectWidth, bottom: rectHeight,
		})),
	} as unknown as HTMLCanvasElement

	return { canvas, ctx2d }
}

describe('useChartCanvas', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('dpr defaults to 1 when window.devicePixelRatio is not set', () => {
		// happy-dom sets window.devicePixelRatio to 1 by default
		const { dpr } = useChartCanvas()
		expect(dpr.value).toBe(1)
	})

	it('dpr reads window.devicePixelRatio when available', () => {
		Object.defineProperty(window, 'devicePixelRatio', { value: 2, writable: true, configurable: true })
		const { setupCanvas, dpr } = useChartCanvas()
		const { canvas } = makeCanvasMock()
		setupCanvas(canvas)
		expect(dpr.value).toBe(2)
		// Restore
		Object.defineProperty(window, 'devicePixelRatio', { value: 1, writable: true, configurable: true })
	})

	it('setupCanvas sets width and height from getBoundingClientRect', () => {
		const { setupCanvas, width, height } = useChartCanvas()
		const { canvas } = makeCanvasMock(1024, 512)
		setupCanvas(canvas)
		expect(width.value).toBe(1024)
		expect(height.value).toBe(512)
	})

	it('setupCanvas acquires a 2d context', () => {
		const { setupCanvas, ctx } = useChartCanvas()
		const { canvas } = makeCanvasMock()
		setupCanvas(canvas)
		expect(canvas.getContext).toHaveBeenCalledWith('2d')
		expect(ctx.value).not.toBeNull()
	})

	it('clear() does nothing when ctx is null (no crash)', () => {
		const { clear } = useChartCanvas()
		expect(() => clear()).not.toThrow()
	})

	it('clear() calls clearRect with full dimensions after setup', () => {
		const { setupCanvas, clear, ctx } = useChartCanvas()
		const { canvas, ctx2d } = makeCanvasMock(400, 300)
		setupCanvas(canvas)
		clear()
		expect(ctx2d.clearRect).toHaveBeenCalledWith(0, 0, 400, 300)
	})

	it('clear(color) fills canvas with the given background color', () => {
		const { setupCanvas, clear, ctx } = useChartCanvas()
		const { canvas, ctx2d } = makeCanvasMock()
		setupCanvas(canvas)
		clear('#ffffff')
		expect(ctx2d.fillRect).toHaveBeenCalledWith(0, 0, 800, 400)
	})

	it('resizeTick increments when size actually changes', () => {
		const { setupCanvas, resizeTick } = useChartCanvas()
		const initialTick = resizeTick.value
		const { canvas } = makeCanvasMock(400, 300)
		setupCanvas(canvas)
		expect(resizeTick.value).toBeGreaterThan(initialTick)
	})
})
