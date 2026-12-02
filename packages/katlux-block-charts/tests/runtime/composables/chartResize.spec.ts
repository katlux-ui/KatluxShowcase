import { describe, it, expect, vi } from 'vitest'
import { useChartCanvas } from '#block-charts/composables/useChartCanvas'

describe('chartResize & hidden tab mount handling', () => {
	it('increments resizeTick when canvas is resized from 0 to positive dimensions (tab becomes visible)', () => {
		const { setupCanvas, resizeTick, width, height } = useChartCanvas()

		const canvas = document.createElement('canvas')
		// Simulate element in hidden tab: clientWidth = 0, clientHeight = 0
		Object.defineProperty(canvas, 'clientWidth', { value: 0, configurable: true })
		Object.defineProperty(canvas, 'clientHeight', { value: 0, configurable: true })
		canvas.getBoundingClientRect = () => ({
			width: 0,
			height: 0,
			top: 0,
			left: 0,
			bottom: 0,
			right: 0,
			x: 0,
			y: 0,
			toJSON: () => {}
		})

		setupCanvas(canvas)

		const initialTick = resizeTick.value

		// Now simulate tab becoming visible and resize observer callback triggered
		// In useChartCanvas, applySize updates size and increments resizeTick
		canvas.getBoundingClientRect = () => ({
			width: 800,
			height: 400,
			top: 0,
			left: 0,
			bottom: 400,
			right: 800,
			x: 0,
			y: 0,
			toJSON: () => {}
		})

		// Simulating resize observer event
		const resizeObserverMock = (window as any).ResizeObserver
		if (resizeObserverMock) {
			// Trigger resize
			setupCanvas(canvas)
		}

		expect(resizeTick.value).toBeGreaterThan(initialTick)
		expect(width.value).toBe(800)
		expect(height.value).toBe(400)
	})
})
