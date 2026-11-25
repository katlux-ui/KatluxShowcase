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
	normalizeFilter,
	compileFilter,
	useFilterLogic
} from '../../services/utils/filterLogic'
import { EDataFilterOperator } from '../../services/types'

describe('filterLogic branch coverage', () => {
	it('isEncryptedPayload handles primitives, null, and __encrypted flag', () => {
		expect(isEncryptedPayload(null)).toBe(false)
		expect(isEncryptedPayload('str')).toBe(false)
		expect(isEncryptedPayload({ __encrypted: false })).toBe(false)
		expect(isEncryptedPayload({ __encrypted: true })).toBe(true)
	})

	it('extractFilterFieldNames extracts from all filter shapes', () => {
		expect(extractFilterFieldNames(null)).toEqual([])
		expect(extractFilterFieldNames({
			and: [{ or: [{ nand: [{ nor: [{ not: { field: 'a', value: 1 } }] }] }] }],
			field: [{ b: 1 }],
		})).toEqual(expect.arrayContaining(['a', 'b']))
		expect(extractFilterFieldNames({ field: { operator: '==', field: { c: 1 } } })).toEqual(['c'])
		expect(extractFilterFieldNames({ field: { d: 1, e: 2 } })).toEqual(['d', 'e'])
		expect(extractFilterFieldNames({ operator: '==', active: true, f: 1 })).toEqual(['f'])
	})

	it('compareContains handles arrays, nulls, and encrypted payloads', () => {
		expect(compareContains('abc', '')).toBe(true)
		expect(compareContains('abc', null)).toBe(true)
		expect(compareContains(null, 'a')).toBe(false)
		expect(compareContains({ __encrypted: true }, 'a')).toBe(false)
		expect(compareContains('a', { __encrypted: true })).toBe(false)
		expect(compareContains(['foo', 'bar'], 'ba')).toBe(true)
		expect(compareContains('hello', ['xyz', 'ell'])).toBe(true)
	})

	it('compareIn handles arrays, Sets, strings, and encrypted payloads', () => {
		expect(compareIn('a', null)).toBe(false)
		expect(compareIn({ __encrypted: true }, ['a'])).toBe(false)
		expect(compareIn(['a', 'b'], ['b', 'c'])).toBe(true)
		expect(compareIn(['a', 'b'], new Set(['b']))).toBe(true)
		expect(compareIn('B', new Set(['b']))).toBe(true)
		expect(compareIn('z', new Set(['b']))).toBe(false)
		expect(compareIn('hello', 'ell')).toBe(true)
		expect(compareIn([1, 2], 2)).toBe(true)
		expect(compareIn(2, 2)).toBe(true)
	})

	it('compareEqual handles all type combinations', () => {
		expect(compareEqual({ __encrypted: true }, 'a')).toBe(false)
		expect(compareEqual(null, undefined)).toBe(false)
		expect(compareEqual(1, 1)).toBe(true)
		expect(compareEqual(true, false)).toBe(false)
		expect(compareEqual('123', 123)).toBe(true)
		expect(compareEqual({ a: 1 }, { a: 1 })).toBe(false)
	})

	it('compareValues handles Dates, ISO strings, numbers, nulls, and encrypted payloads', () => {
		expect(compareValues({ __encrypted: true }, 1)).toBe(0)
		expect(compareValues(null, 1)).toBe(-1)
		expect(compareValues(1, null)).toBe(1)
		expect(compareValues(new Date('2026-01-01'), new Date('2026-01-02'))).toBe(-1)
		expect(compareValues(new Date('invalid'), new Date('2026-01-02'))).toBe(1)
		expect(compareValues('2026-01-01', '2026-01-02')).toBe(-1)
		expect(compareValues('2026-01-01 10:00:00', '2026-01-01T10:00:00Z')).toBe(0)
		expect(compareValues('100', '20')).toBe(1)
		expect(compareValues('apple', 'banana')).toBe(-1)
		expect(compareValues(true, false)).toBeGreaterThan(0)
	})

	it('applyOperator handles Between (array & object) and all operators', () => {
		expect(applyOperator(EDataFilterOperator.Between, null, [1, 5])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, [1, 5])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, [1, null])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, [null, 5])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, [null, null])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, { min: 1, max: 5 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, { from: 1 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, { end: 5 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, 'invalid')).toBe(false)
		expect(applyOperator(EDataFilterOperator.Nand, { a: 1 }, [{ a: 2 }])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Nor, { a: 1 }, [{ a: 2 }])).toBe(true)
		expect(applyOperator(EDataFilterOperator.NotIn, 'a', ['b'])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Like, 'hello', 'ell')).toBe(true)
		expect(applyOperator('unknown', 1, 1)).toBe(true)
	})

	it('compareAnd and compareOr handle null, object, and inactive subfilters', () => {
		expect(compareAnd({ a: 1 }, null)).toBe(true)
		expect(compareAnd({ a: 1 }, { f1: { a: 1, active: true }, f2: { a: 2, active: false } })).toBe(true)
		expect(compareOr({ a: 1 }, null)).toBe(true)
		expect(compareOr({ a: 1 }, { f1: { a: 2, active: false } })).toBe(true)
		expect(compareOr({ a: 1 }, [{ a: 2 }, { a: 1 }])).toBe(true)
	})

	it('normalizeFilter and compileFilter handle all compound and leaf branches', () => {
		expect(normalizeFilter(null)).toBeNull()
		expect(normalizeFilter({ active: false, a: 1 })).toBeNull()
		expect(normalizeFilter({ nand: [{ a: 1 }] })?.operator).toBe(EDataFilterOperator.Nand)
		expect(normalizeFilter({ nor: [{ a: 1 }] })?.operator).toBe(EDataFilterOperator.Nor)
		expect(normalizeFilter({ not: { active: false } })).toBeNull()
		expect(normalizeFilter({ operator: 'not', field: { a: 1 } })?.operator).toBe('not')
		expect(normalizeFilter({ operator: 'not', field: null })).toBeNull()
		expect(normalizeFilter({ operator: EDataFilterOperator.And, field: { f1: { a: 1 } } })?.operator).toBe(EDataFilterOperator.And)
		expect(normalizeFilter({ operator: EDataFilterOperator.Equal, field: { or: [{ a: 1 }] } })?.operator).toBe(EDataFilterOperator.Or)
		expect(normalizeFilter({ field: 'email', value: 'x@y.com' })?.operator).toBe(EDataFilterOperator.Equal)
		expect(normalizeFilter({ a: 1, b: 2 })?.operator).toBe(EDataFilterOperator.And)
		expect(normalizeFilter({})).toBeNull()

		// compileFilter branches for 0, 1, 2, 3+ subfilters
		expect(compileFilter({ and: [] })({ a: 1 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }] })({ a: 1 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 2 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 1, b: 2, c: 4 })).toBe(false)

		expect(compileFilter({ or: [] })({ a: 1 })).toBe(false)
		expect(compileFilter({ or: [{ a: 1 }] })({ a: 1 })).toBe(true)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }] })({ a: 2, b: 2 })).toBe(true)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 0, b: 0, c: 0 })).toBe(false)

		expect(compileFilter({ nand: [] })({ a: 1 })).toBe(false)
		expect(compileFilter({ nand: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 3 })).toBe(true)
		expect(compileFilter({ nand: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 2 })).toBe(false)

		expect(compileFilter({ nor: [] })({ a: 1 })).toBe(true)
		expect(compileFilter({ nor: [{ a: 1 }, { b: 2 }] })({ a: 0, b: 0 })).toBe(true)
		expect(compileFilter({ nor: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 0 })).toBe(false)

		expect(compileFilter({ not: { a: 1 } })({ a: 2 })).toBe(true)

		// Equal / NotEqual / Contains / In / NotIn with row.data fallback
		expect(compileFilter({ operator: EDataFilterOperator.NotEqual, field: { name: 'bob' } })({ data: { name: 'alice' } })).toBe(true)
		expect(compileFilter({ operator: EDataFilterOperator.Contains, field: { name: '' } })({ name: 'alice' })).toBe(true)
		expect(compileFilter({ operator: EDataFilterOperator.Contains, field: { name: 'lic' } })({ data: { name: 'alice' } })).toBe(true)
		expect(compileFilter({ operator: EDataFilterOperator.Contains, field: { tags: 42 } })({ tags: [42] })).toBe(true)
		expect(compileFilter({ operator: EDataFilterOperator.NotIn, field: { role: new Set(['admin', 1]) } })({ role: 'user' })).toBe(true)
		expect(compileFilter({ operator: EDataFilterOperator.In, field: { code: [1, 2] } })({ code: 2 })).toBe(true)
	})

	it('useFilterLogic delegates all helpers with defaultOptions and explicit options', () => {
		const fl = useFilterLogic({ trim: true } as any)
		expect(fl.compareEqual('A', 'a')).toBe(true)
		expect(fl.compareEqual('A', 'a', { trim: false } as any)).toBe(true)
		expect(fl.compareIn('A', ['a'])).toBe(true)
		expect(fl.compareIn('A', ['a'], { trim: false } as any)).toBe(true)
		expect(fl.compareContains('Abc', 'a')).toBe(true)
		expect(fl.compareContains('Abc', 'a', { trim: false } as any)).toBe(true)
		expect(fl.compareValues(5, 3)).toBe(1)
		expect(fl.compareValues(5, 3, { trim: false } as any)).toBe(1)
		expect(fl.applyOperator('==', 'A', 'a')).toBe(true)
		expect(fl.applyOperator('==', 'A', 'a', { trim: false } as any)).toBe(true)
		expect(fl.evaluateFilter({ name: 'alice' }, { name: 'ALICE' } as any)).toBe(true)
		expect(fl.evaluateFilter({ name: 'alice' }, { name: 'ALICE' } as any, { trim: false } as any)).toBe(true)
		expect(fl.filterTreeData([{ id: 1, parentId: null, name: 'ALICE' }], { name: 'alice' } as any, { idKey: 'id', parentKey: 'parentId' })).toBeDefined()
		expect(fl.filterTreeData([{ id: 1, parentId: null, name: 'ALICE' }], { name: 'alice' } as any, { idKey: 'id', parentKey: 'parentId', normalizeOptions: { trim: false } as any })).toBeDefined()
		expect(fl.filterData([{ name: 'ALICE' }], { name: 'alice' } as any).results).toHaveLength(1)
		expect(fl.filterData([{ name: 'ALICE' }], { name: 'alice' } as any, { normalizeOptions: { trim: false } as any }).results).toHaveLength(1)
	})
})
