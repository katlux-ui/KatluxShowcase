import { describe, it, expect, vi } from 'vitest'
import { applyMask, extractRawValue, useKMaskTextboxLogic } from '#toolkit/components/KMaskTextbox/KMaskTextbox.logic'

describe('useKMaskTextboxLogic Unit Tests', () => {
	it('formats raw digits using date mask properly', () => {
		const masked = applyMask('19082026', 'DD/MM/YYYY')
		expect(masked).toBe('19/08/2026')
	})

	it('extracts raw digits from masked value', () => {
		const raw = extractRawValue('19/08/2026', 'DD/MM/YYYY')
		expect(raw).toBe('19082026')
	})

	it('handles uppercase case-conversion mask (A)', () => {
		const masked = applyMask('abc123', 'AAA-999')
		expect(masked).toBe('ABC-123')
	})

	it('updates modelValue on masked input and handles clear', () => {
		const emit = vi.fn()
		const { maskedValue, handleClear } = useKMaskTextboxLogic({ mask: '99-99', modelValue: '1234' }, emit)

		expect(maskedValue.value).toBe('12-34')

		handleClear()
		expect(emit).toHaveBeenCalledWith('update:modelValue', '')
	})
})
