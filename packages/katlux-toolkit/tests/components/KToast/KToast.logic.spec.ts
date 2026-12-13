import { describe, it, expect, vi } from 'vitest'
import { effectScope } from 'vue'
import { useKToastLogic } from '#toolkit/components/KToast/KToast.logic'

describe('useKToastLogic Unit Tests', () => {
	it('auto-dismisses toast after specified timeout duration', () => {
		vi.useFakeTimers()
		const emit = vi.fn()
		useKToastLogic({ modelValue: true, timeout: 2000 }, emit)

		vi.advanceTimersByTime(2000)
		expect(emit).toHaveBeenCalledWith('update:modelValue', false)

		vi.useRealTimers()
	})

	it('cancels auto-dismiss timer when effect scope is disposed (preventing unmounted emit calls)', () => {
		vi.useFakeTimers()
		const emit = vi.fn()

		const scope = effectScope()
		scope.run(() => {
			useKToastLogic({ modelValue: true, timeout: 2000 }, emit)
		})

		// Advance 1 second, then unmount/dispose scope
		vi.advanceTimersByTime(1000)
		scope.stop()

		// Advance past timeout
		vi.advanceTimersByTime(2000)
		expect(emit).not.toHaveBeenCalled()

		vi.useRealTimers()
	})

	it('pauses and resumes timeout when pause() and resume() are called', () => {
		vi.useFakeTimers()
		const emit = vi.fn()

		const scope = effectScope()
		let logic: any
		scope.run(() => {
			logic = useKToastLogic({ modelValue: true, timeout: 3000, pauseOnHover: true }, emit)
		})

		// Advance 1000ms
		vi.advanceTimersByTime(1000)
		expect(emit).not.toHaveBeenCalled()

		// Pause
		logic.pause()

		// Wait 4000ms while paused
		vi.advanceTimersByTime(4000)
		expect(emit).not.toHaveBeenCalled()

		// Resume
		logic.resume()

		// Advance 1000ms (still ~1000ms left)
		vi.advanceTimersByTime(1000)
		expect(emit).not.toHaveBeenCalled()

		// Advance remaining time
		vi.advanceTimersByTime(1100)
		expect(emit).toHaveBeenCalledWith('update:modelValue', false)
		expect(emit).toHaveBeenCalledWith('close')

		scope.stop()
		vi.useRealTimers()
	})
})

