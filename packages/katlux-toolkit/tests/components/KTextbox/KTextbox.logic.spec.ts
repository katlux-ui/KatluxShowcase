import { describe, it, expect, vi } from 'vitest'
import { useKTextboxLogic } from '#toolkit/components/KTextbox/KTextbox.logic'

describe('useKTextboxLogic Unit Tests', () => {
	it('emits update:modelValue when text changes or clear is called', () => {
		const emit = vi.fn()
		const { text, clear, showClear } = useKTextboxLogic({ modelValue: 'hello', showClear: true }, emit)

		expect(showClear.value).toBe(true)

		text.value = 'world'
		expect(emit).toHaveBeenCalledWith('update:modelValue', 'world')

		clear()
		expect(emit).toHaveBeenCalledWith('update:modelValue', '')
	})
})
