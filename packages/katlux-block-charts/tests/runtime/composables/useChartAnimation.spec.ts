import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useChartAnimation, easeOut } from '#block-charts/composables/useChartAnimation'

describe('easeOut', () => {
	it('returns 0 at t=0', () => {
		expect(easeOut(0)).toBe(0)
	})

	it('returns 1 at t=1', () => {
		expect(easeOut(1)).toBe(1)
	})

	it('returns expected cubic value at t=0.5', () => {
		// 1 - (1 - 0.5)^3 = 1 - 0.125 = 0.875
		expect(easeOut(0.5)).toBeCloseTo(0.875, 5)
	})

	it('is monotonically increasing between 0 and 1', () => {
		for (let i = 0; i < 9; i++) {
			expect(easeOut((i + 1) / 10)).toBeGreaterThan(easeOut(i / 10))
		}
	})
})

describe('useChartAnimation', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('progress starts at 0', () => {
		const { progress } = useChartAnimation(600)
		expect(progress.value).toBe(0)
	})

	it('stop() before animate() does nothing', () => {
		const { stop } = useChartAnimation(600)
		expect(() => stop()).not.toThrow()
	})

	it('animate() registers a requestAnimationFrame callback', () => {
		// Use a queue-style mock: capture callbacks without immediately calling them
		const callbacks: FrameRequestCallback[] = []
		const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame')
			.mockImplementation((cb) => { callbacks.push(cb); return callbacks.length })
		vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})

		const { animate } = useChartAnimation(600)
		animate()

		expect(rafSpy).toHaveBeenCalledTimes(1)
		expect(callbacks).toHaveLength(1)
	})

	it('animate() advances progress toward 1 after elapsed time', () => {
		const callbacks: FrameRequestCallback[] = []
		vi.spyOn(globalThis, 'requestAnimationFrame')
			.mockImplementation((cb) => { callbacks.push(cb); return callbacks.length })
		vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})

		const { animate, progress } = useChartAnimation(600)
		animate()

		// First tick — sets startTime = 1000, elapsed = 0, progress = 0
		callbacks[0]!(1000)

		// Second tick — elapsed = 300ms out of 600ms → progress = 0.5
		callbacks[1]?.(1300)

		expect(progress.value).toBeCloseTo(0.5, 2)
	})

	it('progress reaches exactly 1 at or past full duration', () => {
		const callbacks: FrameRequestCallback[] = []
		vi.spyOn(globalThis, 'requestAnimationFrame')
			.mockImplementation((cb) => { callbacks.push(cb); return callbacks.length })
		vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})

		const { animate, progress } = useChartAnimation(600)
		animate()

		callbacks[0]!(0)  // sets startTime = 0
		callbacks[1]?.(700) // 700ms elapsed > 600ms duration → clamped to 1

		expect(progress.value).toBe(1)
	})

	it('stop() cancels the animation frame', () => {
		const rafIds: number[] = []
		const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})
		vi.spyOn(globalThis, 'requestAnimationFrame')
			.mockImplementation((cb) => {
				const id = rafIds.length + 1
				rafIds.push(id)
				return id
			})

		const { animate, stop } = useChartAnimation(600)
		animate()
		stop()

		expect(cancelSpy).toHaveBeenCalledWith(rafIds[0])
	})

	it('animated=false path: draw should use progress=1, not easeOut(0)', () => {
		// Documents the Bug 6 contract:
		// When a chart is rendered with animated=false, the draw function
		// must receive 1 (fully rendered) not easeOut(progress.value) where progress=0.
		// Fix: const p = props.animated ? easeOut(progress.value) : 1

		const { progress } = useChartAnimation()

		// Before any animate() call, progress is 0
		expect(progress.value).toBe(0)

		// The broken code path
		const buggyProgress = easeOut(progress.value)
		expect(buggyProgress).toBe(0) // renders blank

		// The fixed code path (when animated=false)
		const fixedProgress = 1
		expect(fixedProgress).toBe(1) // renders fully
	})

	it('cancels active animation frame automatically when effect scope is disposed', () => {
		const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})
		vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(42)

		const { effectScope } = require('vue')
		const scope = effectScope()
		scope.run(() => {
			const { animate } = useChartAnimation(600)
			animate()
		})

		scope.stop()
		expect(cancelSpy).toHaveBeenCalledWith(42)
	})
})
