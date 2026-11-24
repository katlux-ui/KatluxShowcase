import { describe, it, expect, vi } from 'vitest'
import { useKTextareaLogic } from '#toolkit/components/KTextarea/KTextarea.logic'

describe('useKTextareaLogic Unit Tests', () => {
	it('binds text computed model to emit update:modelValue', () => {
		const emit = vi.fn()
		const { text } = useKTextareaLogic({ modelValue: 'Initial notes' }, emit)

		expect(text.value).toBe('Initial notes')

		text.value = 'Updated notes'
		expect(emit).toHaveBeenCalledWith('update:modelValue', 'Updated notes')
	})
})
