import { describe, it, expect } from 'vitest'
import {
	compareValues,
	applyOperator,
	evaluateFilter,
	filterData,
	useFilterLogic
} from '../../services/utils/filterLogic'
import { EDataFilterOperator } from '../../services/types'

describe('BUG-067: Filter Logic Enhancements (Between Operator & Numeric Coercion)', () => {
	describe('1. compareValues Numeric and Date Coercion', () => {
		it('compares numeric strings vs numbers without lexicographical inversion', () => {
			// Bug condition: '100000' < '82000' was true under string comparison!
			expect(compareValues('100000', 82000)).toBeGreaterThan(0)
			expect(compareValues(82000, '100000')).toBeLessThan(0)
			expect(compareValues('100000', '82000')).toBeGreaterThan(0)
			expect(compareValues('82000', '100000')).toBeLessThan(0)
			expect(compareValues('100000', 100000)).toBe(0)
			expect(compareValues(100000, '100000')).toBe(0)
		})

		it('handles decimal and negative numbers accurately', () => {
			expect(compareValues('-5.5', -5.2)).toBeLessThan(0)
			expect(compareValues('-5.2', '-5.5')).toBeGreaterThan(0)
			expect(compareValues('0', 0)).toBe(0)
			expect(compareValues('3.14159', 3.14)).toBeGreaterThan(0)
		})

		it('compares ISO date strings and Date objects by epoch timestamp', () => {
			const d1 = '2026-01-15T10:00:00Z'
			const d2 = '2026-06-20T12:00:00Z'
			expect(compareValues(d1, d2)).toBeLessThan(0)
			expect(compareValues(d2, d1)).toBeGreaterThan(0)

			const dateObj1 = new Date(d1)
			const dateObj2 = new Date(d2)
			expect(compareValues(dateObj1, dateObj2)).toBeLessThan(0)
			expect(compareValues(dateObj2, d1)).toBeGreaterThan(0)
			expect(compareValues(d1, dateObj1)).toBe(0)

			// Simple dates YYYY-MM-DD
			expect(compareValues('2026-01-01', '2026-02-01')).toBeLessThan(0)
		})

		it('falls back to localeCompare for non-numeric strings', () => {
			expect(compareValues('apple', 'banana')).toBeLessThan(0)
			expect(compareValues('banana', 'apple')).toBeGreaterThan(0)
			expect(compareValues('apple', 'apple')).toBe(0)
		})

		it('handles null and undefined values safely', () => {
			expect(compareValues(null, 50)).toBeLessThan(0)
			expect(compareValues(50, null)).toBeGreaterThan(0)
			expect(compareValues(undefined, 50)).toBeLessThan(0)
			expect(compareValues(null, null)).toBe(0)
			expect(compareValues(undefined, undefined)).toBe(0)
		})
	})

	describe('2. EDataFilterOperator.Between Operator Support', () => {
		it('correctly matches numbers between 50,000 and 100,000 using array [min, max]', () => {
			const range = [50000, 100000]

			// Inside range
			expect(applyOperator(EDataFilterOperator.Between, 75000, range)).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, '75000', range)).toBe(true)

			// Boundaries (inclusive)
			expect(applyOperator(EDataFilterOperator.Between, 50000, range)).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, '50000', range)).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, 100000, range)).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, '100000', range)).toBe(true)

			// Outside range
			expect(applyOperator(EDataFilterOperator.Between, 49999, range)).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, '49999', range)).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, 100001, range)).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, '100001', range)).toBe(false)
		})

		it('supports object range input { min, max } and { from, to }', () => {
			expect(applyOperator(EDataFilterOperator.Between, 75000, { min: 50000, max: 100000 })).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, 40000, { min: 50000, max: 100000 })).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, 75000, { from: 50000, to: 100000 })).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, 120000, { from: 50000, to: 100000 })).toBe(false)
		})

		it('handles open-ended range bounds [min, undefined] and [undefined, max]', () => {
			expect(applyOperator(EDataFilterOperator.Between, 60000, [50000, undefined])).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, 40000, [50000, undefined])).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, 60000, [undefined, 100000])).toBe(true)
			expect(applyOperator(EDataFilterOperator.Between, 120000, [undefined, 100000])).toBe(false)
		})

		it('returns false for null, undefined, or encrypted row values', () => {
			const range = [50000, 100000]
			expect(applyOperator(EDataFilterOperator.Between, null, range)).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, undefined, range)).toBe(false)
			expect(applyOperator(EDataFilterOperator.Between, { __encrypted: true, ciphertext: 'abc' }, range)).toBe(false)
		})

		it('filters datasets using filterData with EDataFilterOperator.Between', () => {
			const dataset = [
				{ id: 1, name: 'Alice', salary: 45000 },
				{ id: 2, name: 'Bob', salary: 50000 },
				{ id: 3, name: 'Charlie', salary: 75000 },
				{ id: 4, name: 'Diana', salary: '95000' }, // string representation!
				{ id: 5, name: 'Eve', salary: 100000 },
				{ id: 6, name: 'Frank', salary: 115000 }
			]

			const filter = {
				operator: EDataFilterOperator.Between,
				field: { salary: [50000, 100000] },
				active: true
			}

			const { results } = filterData(dataset, filter)
			expect(results.map(r => r.id)).toEqual([2, 3, 4, 5])
		})

		it('works with useFilterLogic composable', () => {
			const logic = useFilterLogic()
			expect(logic.applyOperator(EDataFilterOperator.Between, 75000, [50000, 100000])).toBe(true)
			expect(logic.compareValues('100000', 82000)).toBeGreaterThan(0)
		})
	})
})

