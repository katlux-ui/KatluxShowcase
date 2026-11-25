import { describe, it, expect } from 'vitest'
import { foldAscii, normalizeFilterValue } from '../../services/utils/normalization'

describe('normalization branch coverage', () => {
	it('foldAscii handles empty string, extended Latin, Cyrillic Short I, and Greek sigma', () => {
		expect(foldAscii('')).toBe('')
		expect(foldAscii('İstanbul Şişli ß Æ Œ Đ Þ Ħ Ə')).toContain('istanbul')
		expect(foldAscii('Йошкар-Ола ς')).toContain('й')
	})

	it('normalizeFilterValue handles null, undefined, objects, locale, asciiFold, and custom normalizer', () => {
		expect(normalizeFilterValue(null)).toBe('')
		expect(normalizeFilterValue(undefined)).toBe('')
		expect(normalizeFilterValue({ b: 2, a: 1 })).toBe('{"a":1,"b":2}')
		expect(normalizeFilterValue('İSTANBUL', { locale: 'tr', asciiFold: true })).toBe('istanbul')
		expect(normalizeFilterValue('abc', { normalizer: (v) => v.toUpperCase() })).toBe('ABC')
	})
})

