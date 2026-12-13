import { describe, it, expect } from 'vitest'
import { foldAscii, normalizeFilterValue } from '../../services/utils/normalization'

describe('normalization branch coverage', () => {
	it('foldAscii folds extended Latin characters, preserves Cyrillic Short I, and folds Greek final sigma', () => {
		expect(foldAscii('')).toBe('')
		expect(foldAscii('İstanbul Şişli ß ẞ Ł ł Ø ø Æ æ Œ œ Đ đ Ð ð Þ þ Ħ ħ Ə ə')).toBe(
			'istanbul sisli ss ss l l o o ae ae oe oe d d d d th th h h e e'
		)
		expect(foldAscii('Çelik Ğüzel Ölçü ı')).toBe('celik guzel olcu i')
		expect(foldAscii('Йошкар-Ола й ς')).toBe('йошкар-ола й σ')
	})

	it('normalizeFilterValue handles primitives, objects, special instances, locale/asciiFold, custom normalizer, and rejects non-serializable types', () => {
		expect(normalizeFilterValue(null)).toBe('')
		expect(normalizeFilterValue(undefined)).toBe('')
		// ASCII fast path
		expect(normalizeFilterValue('  Hello World  ')).toBe('hello world')
		expect(normalizeFilterValue(42)).toBe('42')
		expect(normalizeFilterValue(true)).toBe('true')

		// Canonical object / Date / RegExp / Set / Map serialization
		expect(normalizeFilterValue({ b: 2, a: 1 })).toBe('{"a":1,"b":2}')
		expect(normalizeFilterValue(new Date('2026-01-02T03:04:05.000Z'))).toBe('2026-01-02t03:04:05.000z')
		expect(normalizeFilterValue(new Date('invalid'))).toBe('')
		expect(normalizeFilterValue(/AbC/gi)).toBe('/abc/gi')
		expect(normalizeFilterValue(new Set(['B', 'A']))).toBe('["b","a"]')
		expect(normalizeFilterValue(new Map([['b', 2], ['a', 1]]))).toBe('{"a":1,"b":2}')

		// Default Unicode normalization strips combining dot above (U+0307) and folds Greek final sigma
		expect(normalizeFilterValue('İSTANBUL ς')).toBe('istanbul σ')
		// Locale-only branch (Turkish capital I -> dotless ı, capital İ -> dotted i)
		expect(normalizeFilterValue('IŞIK İSTANBUL', { locale: 'tr' })).toBe('ışık istanbul')
		// asciiFold branch
		expect(normalizeFilterValue('İSTANBUL Şişli', { locale: 'tr', asciiFold: true })).toBe('istanbul sisli')
		// Custom normalizer runs after baseline normalization
		expect(normalizeFilterValue('  AbC  ', { normalizer: (v) => v.toUpperCase() })).toBe('ABC')

		// Non-serializable function and symbol inputs throw TypeError
		expect(() => normalizeFilterValue(() => {})).toThrow(TypeError)
		expect(() => normalizeFilterValue(Symbol('s'))).toThrow(TypeError)
	})
})

