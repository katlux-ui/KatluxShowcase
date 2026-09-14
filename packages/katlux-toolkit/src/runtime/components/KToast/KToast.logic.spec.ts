import { describe, it, expect, vi } from 'vitest'
import { effectScope } from 'vue'
import { useKToastLogic } from './KToast.logic'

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
})
