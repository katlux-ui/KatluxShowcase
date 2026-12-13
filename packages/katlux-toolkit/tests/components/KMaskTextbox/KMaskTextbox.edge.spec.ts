import { describe, it, expect } from 'vitest'
import { applyMask, extractRawValue, handleMaskInput } from '#toolkit/components/KMaskTextbox/KMaskTextbox.logic'

describe('KMaskTextbox Edge Cases Unit Tests', () => {
	it('prevents input characters beyond defined mask length', () => {
		const result = handleMaskInput('1234567890', '99-99', '12-34')
		expect(result).toBe('12-34') // rejected overshoot
	})

	it('handles alphanumeric and case-folding patterns (* and A)', () => {
		const masked = applyMask('a1b2', '*9A9')
		expect(masked).toBe('a1B2')
		expect(extractRawValue(masked, '*9A9')).toBe('a1B2')
	})
})
