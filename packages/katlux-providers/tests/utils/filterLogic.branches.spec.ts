import { describe, it, expect } from 'vitest'
import {
	isEncryptedPayload,
	extractFilterFieldNames,
	compareContains,
	compareIn,
	compareEqual,
	compareValues,
	compareAnd,
	compareOr,
	applyOperator,
	evaluateFilter
} from '../../services/utils/filterLogic'
import { EDataFilterOperator } from '../../services/types'

describe('filterLogic branch coverage', () => {
	it('isEncryptedPayload handles primitives, objects, and __encrypted flag', () => {
		expect(isEncryptedPayload(null)).toBe(false)
		expect(isEncryptedPayload('str')).toBe(false)
		expect(isEncryptedPayload({ __encrypted: false })).toBe(false)
		expect(isEncryptedPayload({ __encrypted: true })).toBe(true)
	})

	it('extractFilterFieldNames handles all filter shapes', () => {
		expect(extractFilterFieldNames(null)).toEqual([])
		expect(extractFilterFieldNames('bad')).toEqual([])
		expect(
			extractFilterFieldNames({
				and: [{ field: 'a' }],
				or: [{ field: { b: 1 } }],
				nand: [{ field: [{ field: 'c' }] }],
				nor: [{ not: { field: { operator: EDataFilterOperator.Equal, field: { d: 1 } } } }],
				e: 5,
				operator: EDataFilterOperator.And,
				active: true
			})
		).toEqual(expect.arrayContaining(['a', 'b', 'c', 'd', 'e']))
	})

	it('compareContains covers empty, null, encrypted, array, and string branches', () => {
		expect(compareContains('abc', '')).toBe(true)
		expect(compareContains('abc', null)).toBe(true)
		expect(compareContains(null, 'a')).toBe(false)
		expect(compareContains({ __encrypted: true }, 'a')).toBe(false)
		expect(compareContains('abc', { __encrypted: true })).toBe(false)
		expect(compareContains(['foo', 'bar'], 'ba')).toBe(true)
		expect(compareContains('hello', ['zzz', 'ell'])).toBe(true)
	})

	it('compareIn covers null, encrypted, array, Set, string, and scalar branches', () => {
		expect(compareIn('a', null)).toBe(false)
		expect(compareIn({ __encrypted: true }, ['a'])).toBe(false)
		expect(compareIn(['a', 'b'], ['b', 'c'])).toBe(true)
		expect(compareIn('b', ['a', 'b'])).toBe(true)
		expect(compareIn(['x', 'y'], new Set(['y']))).toBe(true)
		expect(compareIn('y', new Set(['y']))).toBe(true)
		expect(compareIn('Y', new Set(['y']))).toBe(true)
		expect(compareIn('z', new Set(['y']))).toBe(false)
		expect(compareIn('hello', 'ell')).toBe(true)
		expect(compareIn(['a', 'b'], 'b')).toBe(true)
		expect(compareIn('a', 'a')).toBe(true)
	})

	it('compareEqual covers encrypted, null, string, number, boolean, mixed, and object', () => {
		expect(compareEqual({ __encrypted: true }, 'a')).toBe(false)
		expect(compareEqual('a', { __encrypted: true })).toBe(false)
		expect(compareEqual(null, undefined)).toBe(false)
		expect(compareEqual(null, null)).toBe(true)
		expect(compareEqual('ABC', 'abc')).toBe(true)
		expect(compareEqual(10, 10)).toBe(true)
		expect(compareEqual(true, false)).toBe(false)
		expect(compareEqual('10', 10)).toBe(true)
		expect(compareEqual({}, {})).toBe(false)
	})

	it('compareValues covers encrypted, null, numbers, Dates, ISO strings, and localeCompare', () => {
		expect(compareValues({ __encrypted: true }, 1)).toBe(0)
		expect(compareValues(5, 5)).toBe(0)
		expect(compareValues(null, 5)).toBe(-1)
		expect(compareValues(5, null)).toBe(1)
		expect(compareValues(1, 2)).toBe(-1)
		expect(compareValues(2, 1)).toBe(1)
		expect(compareValues(new Date('2026-01-01'), new Date('2026-01-02'))).toBe(-1)
		expect(compareValues(new Date('invalid'), '2026-01-01')).toBeGreaterThanOrEqual(-1)
		expect(compareValues('2026-11-11', '2026-11-11T00:00:00Z')).toBe(0)
		expect(compareValues('   ', 'abc')).toBeLessThan(0)
		expect(compareValues('alpha', 'beta')).toBeLessThan(0)
		expect(compareValues(true, 'false')).toBeGreaterThan(0)
	})

	it('compareAnd and compareOr handle null, object-valued nested, and inactive filters', () => {
		const row = { id: 1, name: 'Alice' }
		expect(compareAnd(row, null)).toBe(true)
		expect(compareOr(row, null)).toBe(true)
		expect(
			compareAnd(row, {
				f1: { active: false, operator: EDataFilterOperator.Equal, field: { name: 'Bob' } },
				f2: { operator: EDataFilterOperator.Equal, field: { name: 'Alice' } }
			})
		).toBe(true)
		expect(
			compareOr(row, {
				f1: { active: false, operator: EDataFilterOperator.Equal, field: { name: 'Bob' } }
			})
		).toBe(true)
		expect(
			compareOr(row, [
				{ active: true, operator: EDataFilterOperator.Equal, field: { name: 'Bob' } }
			])
		).toBe(false)
	})

	it('applyOperator handles logical and comparison operators', () => {
		const row = { id: 1, name: 'Alice' }
		expect(applyOperator(EDataFilterOperator.And, row, [])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Or, row, [])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Nand, row, [])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Nor, row, [])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Equal, 'a', 'a')).toBe(true)
		expect(applyOperator(EDataFilterOperator.Contains, 'hello', 'ell')).toBe(true)
		expect(applyOperator(EDataFilterOperator.In, 'a', ['a', 'b'])).toBe(true)
		expect(evaluateFilter({ operator: EDataFilterOperator.Equal, field: { name: 'Alice' } }, row)).toBe(true)
	})
})
