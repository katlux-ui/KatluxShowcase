import { describe, it, expect, vi, beforeEach } from 'vitest'
import { warnDeprecatedOnce, clearDeprecationWarnings } from '../../src/runtime/utils/deprecation'

describe('deprecation.ts branch coverage', () => {
	beforeEach(() => {
		clearDeprecationWarnings()
	})

	it('warns once per distinct key and allows resetting via clearDeprecationWarnings', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		try {
			warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')
			warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')
			warnDeprecatedOnce('Comp:other', '<Other> is deprecated.')
			warnDeprecatedOnce('Comp:other', '<Other> is deprecated.')

			expect(warnSpy).toHaveBeenCalledTimes(2)
			expect(warnSpy).toHaveBeenNthCalledWith(1, '[Katlux Toolkit]: <Comp> is deprecated.')
			expect(warnSpy).toHaveBeenNthCalledWith(2, '[Katlux Toolkit]: <Other> is deprecated.')

			clearDeprecationWarnings()
			warnDeprecatedOnce('Comp:alias', '<Comp> is deprecated.')
			expect(warnSpy).toHaveBeenCalledTimes(3)
			expect(warnSpy).toHaveBeenLastCalledWith('[Katlux Toolkit]: <Comp> is deprecated.')
		} finally {
			warnSpy.mockRestore()
		}
	})

	it('suppresses warnings in production mode without recording the key', () => {
		const originalEnv = process.env.NODE_ENV
		process.env.NODE_ENV = 'production'
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		try {
			warnDeprecatedOnce('Comp:prod', '<Comp> is deprecated.')
			expect(warnSpy).not.toHaveBeenCalled()

			process.env.NODE_ENV = originalEnv
			warnDeprecatedOnce('Comp:prod', '<Comp> is deprecated.')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy).toHaveBeenCalledWith('[Katlux Toolkit]: <Comp> is deprecated.')
		} finally {
			process.env.NODE_ENV = originalEnv
			warnSpy.mockRestore()
		}
	})
})

