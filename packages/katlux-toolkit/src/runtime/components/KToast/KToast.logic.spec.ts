import { describe, it, expect, vi } from 'vitest'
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
})
