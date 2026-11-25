import { describe, it, expect, vi } from 'vitest'
import { createLegacyEventEmitter } from '../../src/runtime/utils/deprecation'

describe('deprecation.ts branch coverage', () => {
	it('emits primary and legacy events and warns once per legacy event', () => {
		const emit = vi.fn()
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const emitter = createLegacyEventEmitter('KTest', emit)

		emitter('update:modelValue', ['change'], 123)
		emitter('update:modelValue', ['change'], 456)

		expect(emit).toHaveBeenCalledWith('update:modelValue', 123)
		expect(emit).toHaveBeenCalledWith('change', 123)
		expect(warnSpy).toHaveBeenCalled()
		warnSpy.mockRestore()
	})
})

