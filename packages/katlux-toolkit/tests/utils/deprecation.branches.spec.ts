import { describe, it, expect, vi, beforeEach } from 'vitest'
import { warnDeprecatedOnce, clearDeprecationWarnings } from '../../src/runtime/utils/deprecation'

describe('deprecation.ts branch coverage', () => {
	beforeEach(() => {
		clearDeprecationWarnings()
	})

	it('warns once per key and allows resetting via clearDeprecationWarnings', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')
		warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')

		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith('[Katlux Toolkit]: <Comp> is deprecated.')

		clearDeprecationWarnings()
		warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')
		expect(warnSpy).toHaveBeenCalledTimes(2)

		warnSpy.mockRestore()
	})

	it('suppresses warnings in production mode', () => {
		const originalEnv = process.env.NODE_ENV
		process.env.NODE_ENV = 'production'
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		try {
			warnDeprecatedOnce('Comp:prod', '<Comp> is deprecated.')
			expect(warnSpy).not.toHaveBeenCalled()
		} finally {
			process.env.NODE_ENV = originalEnv
			warnSpy.mockRestore()
		}
	})
})

