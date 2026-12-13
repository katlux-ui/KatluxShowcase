import { describe, it, expect, vi } from 'vitest'
import { ref, watch } from 'vue'
import { useChartViewport } from '#block-charts/composables/useChartViewport'

describe('useChartViewport', () => {
	const createMockWheelEvent = (opts: { ctrlKey?: boolean; shiftKey?: boolean; deltaY?: number; deltaX?: number }) => {
		const preventDefault = vi.fn()
		const currentTarget = {
			getBoundingClientRect: () => ({ left: 50, top: 0, width: 800, height: 400 })
		}
		return {
			ctrlKey: opts.ctrlKey ?? false,
			shiftKey: opts.shiftKey ?? false,
			deltaY: opts.deltaY ?? 0,
			deltaX: opts.deltaX ?? 0,
			clientX: 100,
			clientY: 50,
			currentTarget,
			preventDefault
		} as unknown as WheelEvent & { preventDefault: ReturnType<typeof vi.fn> }
	}

	it('allows normal page scrolling without preventDefault when neither ctrl nor shift is held', () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			wheelNavigation: true
		})

		const evt = createMockWheelEvent({ deltaY: 100 })
		viewport.onWheel(evt)

		expect(evt.preventDefault).not.toHaveBeenCalled()
		expect(viewport.scale.value).toBe(1)
	})

	it('zooms in when ctrlKey is held and wheelNavigation is enabled', () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			wheelNavigation: true
		})

		const evt = createMockWheelEvent({ ctrlKey: true, deltaY: -100 })
		viewport.onWheel(evt)

		expect(evt.preventDefault).toHaveBeenCalled()
		expect(viewport.scale.value).toBeGreaterThan(1)
	})

	it('does not zoom on ctrl+wheel when wheelNavigation is disabled', () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			wheelNavigation: false
		})

		const evt = createMockWheelEvent({ ctrlKey: true, deltaY: -100 })
		viewport.onWheel(evt)

		expect(evt.preventDefault).not.toHaveBeenCalled()
		expect(viewport.scale.value).toBe(1)
	})

	it('does not zoom on ctrl+wheel when zoomable is disabled', () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			zoomable: false
		})

		const evt = createMockWheelEvent({ ctrlKey: true, deltaY: -100 })
		viewport.onWheel(evt)

		expect(evt.preventDefault).not.toHaveBeenCalled()
		expect(viewport.scale.value).toBe(1)
	})

	it('pans when shiftKey is held and viewport is zoomed in (canPan is true)', () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			wheelNavigation: true
		})

		// Zoom in first so canPan becomes true
		viewport.zoomIn()
		expect(viewport.canPan.value).toBe(true)

		const evt = createMockWheelEvent({ shiftKey: true, deltaX: 50 })
		viewport.onWheel(evt)

		expect(evt.preventDefault).toHaveBeenCalled()
		expect(viewport.panOffset.value.x).toBeGreaterThan(0)
	})

	it('triggers watchers on panOffset when zoomTo is called with an anchorX (Finding H)', async () => {
		const plotWidth = ref(800)
		const viewport = useChartViewport({
			plotWidth,
			wheelNavigation: true
		})

		const panWatcher = vi.fn()
		watch(viewport.panOffset, panWatcher)

		// Zoom to 2x with anchor at 200px
		viewport.zoomTo(2, 200)

		await Promise.resolve()
		expect(panWatcher).toHaveBeenCalled()
		expect(viewport.panOffset.value.x).toBeGreaterThan(0)
	})
})
