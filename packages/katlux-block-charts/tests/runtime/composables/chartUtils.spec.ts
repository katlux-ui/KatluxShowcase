import { describe, it, expect } from 'vitest'
import { cleanNumber, safeMax, safeMin } from '#block-charts/composables/chartUtils'

describe('chartUtils', () => {
	describe('cleanNumber', () => {
		it('parses standard numbers', () => {
			expect(cleanNumber(42)).toBe(42)
			expect(cleanNumber(-15.5)).toBe(-15.5)
			expect(cleanNumber(0)).toBe(0)
		})

		it('parses string numbers with spaces and commas (e.g. "1, 200" or "1,200")', () => {
			expect(cleanNumber('1, 200')).toBe(1200)
			expect(cleanNumber('1,200')).toBe(1200)
			expect(cleanNumber(' 1,234.56 ')).toBe(1234.56)
			expect(cleanNumber('1.234,56')).toBe(1234.56)
		})

		it('returns fallback for invalid inputs, NaN, Infinity, null, undefined', () => {
			expect(cleanNumber(null)).toBe(0)
			expect(cleanNumber(undefined)).toBe(0)
			expect(cleanNumber(NaN)).toBe(0)
			expect(cleanNumber(Infinity)).toBe(0)
			expect(cleanNumber('invalid string', 10)).toBe(10)
		})
	})

	describe('safeMax & safeMin without stack overflow', () => {
		it('calculates max and min while filtering out NaN and null-like entries', () => {
			const vals = [10, NaN, 50, null as any, 25, -5]
			expect(safeMax(vals)).toBe(50)
			expect(safeMin(vals)).toBe(-5)
		})

		it('handles all negative numbers correctly', () => {
			const negatives = [-100, -50, -20]
			expect(safeMax(negatives)).toBe(-20)
			expect(safeMin(negatives)).toBe(-100)
		})

		it('returns fallback on empty or completely NaN arrays', () => {
			expect(safeMax([], 10)).toBe(10)
			expect(safeMin([], 0)).toBe(0)
			expect(safeMax([NaN, NaN], 5)).toBe(5)
		})

		it('does NOT throw RangeError on 150k items (unlike Math.max(...arr))', () => {
			const large = new Array(150000).fill(1)
			large[75000] = 99999
			large[1000] = -500

			// Math.max(...large) would throw: RangeError: Maximum call stack size exceeded
			expect(() => safeMax(large)).not.toThrow()
			expect(safeMax(large)).toBe(99999)
			expect(() => safeMin(large)).not.toThrow()
			expect(safeMin(large)).toBe(-500)
		})
	})
})
