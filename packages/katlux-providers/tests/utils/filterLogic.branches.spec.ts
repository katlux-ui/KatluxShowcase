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

	it('extractFilterFieldNames extracts from all filter shapes without duplicates', () => {
		expect(extractFilterFieldNames(null)).toEqual([])
		expect(extractFilterFieldNames('not-an-object')).toEqual([])
		expect(extractFilterFieldNames({
			and: [null, { or: [{ nand: [{ nor: [{ not: { field: 'a', value: 1 } }] }] }] }],
			field: [{ b: 1 }, { a: 2 }],
		})).toEqual(['a', 'not', 'nor', 'nand', 'or', 'b'])
		expect(extractFilterFieldNames({ field: { operator: '==', field: { c: 1 } } })).toEqual(['c'])
		expect(extractFilterFieldNames({ field: { d: 1, e: 2 } })).toEqual(['d', 'e'])
		expect(extractFilterFieldNames({ operator: '==', active: true, f: 1 })).toEqual(['f'])
	})

	it('compareContains handles arrays, nulls, non-matches, and encrypted payloads', () => {
		expect(compareContains('abc', '')).toBe(true)
		expect(compareContains('abc', null)).toBe(true)
		expect(compareContains(null, 'a')).toBe(false)
		expect(compareContains({ __encrypted: true }, 'a')).toBe(false)
		expect(compareContains('a', { __encrypted: true })).toBe(false)
		expect(compareContains(['foo', 'bar'], 'ba')).toBe(true)
		expect(compareContains(['foo', 'bar'], 'baz')).toBe(false)
		expect(compareContains('hello', ['xyz', 'ell'])).toBe(true)
		expect(compareContains('hello', ['xyz', 'qwe'])).toBe(false)
	})

	it('compareIn handles arrays, Sets, strings, non-matches, and encrypted payloads', () => {
		expect(compareIn('a', null)).toBe(false)
		expect(compareIn({ __encrypted: true }, ['a'])).toBe(false)
		expect(compareIn(['a', 'b'], ['b', 'c'])).toBe(true)
		expect(compareIn(['a', 'b'], ['c', 'd'])).toBe(false)
		expect(compareIn(['a', 'b'], new Set(['b']))).toBe(true)
		expect(compareIn(['a', 'b'], new Set(['z']))).toBe(false)
		expect(compareIn('B', new Set(['b']))).toBe(true)
		expect(compareIn('z', new Set(['b']))).toBe(false)
		expect(compareIn('hello', 'ell')).toBe(true)
		expect(compareIn('hello', 'xyz')).toBe(false)
		expect(compareIn([1, 2], 2)).toBe(true)
		expect(compareIn([1, 2], 3)).toBe(false)
		expect(compareIn(2, 2)).toBe(true)
		expect(compareIn(2, 3)).toBe(false)
	})

	it('compareEqual handles all type combinations', () => {
		expect(compareEqual({ __encrypted: true }, 'a')).toBe(false)
		expect(compareEqual(null, undefined)).toBe(false)
		expect(compareEqual(null, null)).toBe(true)
		expect(compareEqual(1, 1)).toBe(true)
		expect(compareEqual(1, 2)).toBe(false)
		expect(compareEqual(true, false)).toBe(false)
		expect(compareEqual(true, true)).toBe(true)
		expect(compareEqual('123', 123)).toBe(true)
		expect(compareEqual('123', 124)).toBe(false)
		expect(compareEqual({ a: 1 }, { a: 1 })).toBe(false)
	})

	it('compareValues handles Dates, ISO strings, numbers, nulls, and encrypted payloads', () => {
		expect(compareValues({ __encrypted: true }, 1)).toBe(0)
		expect(compareValues(null, 1)).toBe(-1)
		expect(compareValues(1, null)).toBe(1)
		expect(compareValues(null, null)).toBe(0)
		expect(compareValues(new Date('2026-01-01'), new Date('2026-01-02'))).toBe(-1)
		expect(compareValues(new Date('2026-01-02'), new Date('2026-01-01'))).toBe(1)
		expect(compareValues(new Date('invalid'), new Date('2026-01-02'))).toBe(1)
		expect(compareValues('2026-01-01', '2026-01-02')).toBe(-1)
		expect(compareValues('2026-01-01 10:00:00', '2026-01-01T10:00:00Z')).toBe(0)
		expect(compareValues('100', '20')).toBe(1)
		expect(compareValues('20', '100')).toBe(-1)
		expect(compareValues('apple', 'banana')).toBe(-1)
		expect(compareValues('banana', 'apple')).toBe(1)
		expect(compareValues(true, false)).toBeGreaterThan(0)
		expect(compareValues(false, true)).toBeLessThan(0)
	})

	it('applyOperator handles Between (array & object) and all operators with positive and negative outcomes', () => {
		expect(applyOperator(EDataFilterOperator.Between, null, [1, 5])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, [1, 5])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 6, [1, 5])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, [1, null])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 0, [1, null])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, [null, 5])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 6, [null, 5])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, [null, null])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 3, { min: 1, max: 5 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 0, { min: 1, max: 5 })).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, { from: 1 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 0, { from: 1 })).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, { end: 5 })).toBe(true)
		expect(applyOperator(EDataFilterOperator.Between, 9, { end: 5 })).toBe(false)
		expect(applyOperator(EDataFilterOperator.Between, 3, 'invalid')).toBe(false)
		expect(applyOperator(EDataFilterOperator.Nand, { a: 1 }, [{ a: 2 }])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Nand, { a: 1 }, [{ a: 1 }])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Nor, { a: 1 }, [{ a: 2 }])).toBe(true)
		expect(applyOperator(EDataFilterOperator.Nor, { a: 1 }, [{ a: 1 }])).toBe(false)
		expect(applyOperator(EDataFilterOperator.NotIn, 'a', ['b'])).toBe(true)
		expect(applyOperator(EDataFilterOperator.NotIn, 'a', ['a'])).toBe(false)
		expect(applyOperator(EDataFilterOperator.Like, 'hello', 'ell')).toBe(true)
		expect(applyOperator(EDataFilterOperator.Like, 'hello', 'xyz')).toBe(false)
		expect(applyOperator('unknown', 1, 1)).toBe(true)
	})

	it('compareAnd and compareOr handle null, object, and inactive subfilters', () => {
		expect(compareAnd({ a: 1 }, null)).toBe(true)
		expect(compareAnd({ a: 1 }, { f1: { a: 1, active: true }, f2: { a: 2, active: false } })).toBe(true)
		expect(compareAnd({ a: 1 }, { f1: { a: 1, active: true }, f2: { a: 2, active: true } })).toBe(false)
		expect(compareOr({ a: 1 }, null)).toBe(true)
		expect(compareOr({ a: 1 }, { f1: { a: 2, active: false } })).toBe(true)
		expect(compareOr({ a: 1 }, [{ a: 2 }, { a: 1 }])).toBe(true)
		expect(compareOr({ a: 1 }, [{ a: 2 }, { a: 3 }])).toBe(false)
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
		expect(normalizeFilter({ field: 'email', value: 'x@y.com' })).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { email: 'x@y.com' },
			active: true
		})
		expect(normalizeFilter({ a: 1, b: 2 })?.operator).toBe(EDataFilterOperator.And)
		expect(normalizeFilter({})).toBeNull()

		// compileFilter branches for 0, 1, 2, 3+ subfilters
		expect(compileFilter({ and: [] })({ a: 1 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }] })({ a: 1 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }] })({ a: 2 })).toBe(false)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 2 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 3 })).toBe(false)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 1, b: 2, c: 3 })).toBe(true)
		expect(compileFilter({ and: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 1, b: 2, c: 4 })).toBe(false)

		expect(compileFilter({ or: [] })({ a: 1 })).toBe(false)
		expect(compileFilter({ or: [{ a: 1 }] })({ a: 1 })).toBe(true)
		expect(compileFilter({ or: [{ a: 1 }] })({ a: 0 })).toBe(false)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }] })({ a: 2, b: 2 })).toBe(true)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }] })({ a: 2, b: 3 })).toBe(false)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 0, b: 0, c: 3 })).toBe(true)
		expect(compileFilter({ or: [{ a: 1 }, { b: 2 }, { c: 3 }] })({ a: 0, b: 0, c: 0 })).toBe(false)

		expect(compileFilter({ nand: [] })({ a: 1 })).toBe(false)
		expect(compileFilter({ nand: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 3 })).toBe(true)
		expect(compileFilter({ nand: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 2 })).toBe(false)

		expect(compileFilter({ nor: [] })({ a: 1 })).toBe(true)
		expect(compileFilter({ nor: [{ a: 1 }, { b: 2 }] })({ a: 0, b: 0 })).toBe(true)
		expect(compileFilter({ nor: [{ a: 1 }, { b: 2 }] })({ a: 1, b: 0 })).toBe(false)

		expect(compileFilter({ not: { a: 1 } })({ a: 2 })).toBe(true)
		expect(compileFilter({ not: { a: 1 } })({ a: 1 })).toBe(false)

		// Equal / NotEqual / Contains / In / NotIn with row.data fallback
		const neq = compileFilter({ operator: EDataFilterOperator.NotEqual, field: { name: 'bob' } })
		expect(neq({ data: { name: 'alice' } })).toBe(true)
		expect(neq({ data: { name: 'bob' } })).toBe(false)

		expect(compileFilter({ operator: EDataFilterOperator.Contains, field: { name: '' } })({ name: 'alice' })).toBe(true)
		const containsLic = compileFilter({ operator: EDataFilterOperator.Contains, field: { name: 'lic' } })
		expect(containsLic({ data: { name: 'alice' } })).toBe(true)
		expect(containsLic({ data: { name: 'bob' } })).toBe(false)
		expect(containsLic({ data: { name: null } })).toBe(false)

		const containsTag = compileFilter({ operator: EDataFilterOperator.Contains, field: { tags: 42 } })
		expect(containsTag({ tags: [42] })).toBe(true)
		expect(containsTag({ tags: [99] })).toBe(false)

		const notInRole = compileFilter({ operator: EDataFilterOperator.NotIn, field: { role: new Set(['admin', 1]) } })
		expect(notInRole({ role: 'user' })).toBe(true)
		expect(notInRole({ role: 'admin' })).toBe(false)

		const inCode = compileFilter({ operator: EDataFilterOperator.In, field: { code: [1, 2] } })
		expect(inCode({ code: 2 })).toBe(true)
		expect(inCode({ code: 3 })).toBe(false)
	})

	it('useFilterLogic propagates defaultOptions and honors explicit per-call option overrides across all helpers', () => {
		const fl = useFilterLogic({ asciiFold: true })

		// Default asciiFold: true folds Turkish diacritics; explicit { asciiFold: false } disables folding
		expect(fl.compareEqual('Şişli', 'sisli')).toBe(true)
		expect(fl.compareEqual('Şişli', 'sisli', { asciiFold: false })).toBe(false)

		expect(fl.compareIn('Şişli', ['sisli'])).toBe(true)
		expect(fl.compareIn('Şişli', ['sisli'], { asciiFold: false })).toBe(false)

		expect(fl.compareContains('Şişli Merkezi', 'sisli')).toBe(true)
		expect(fl.compareContains('Şişli Merkezi', 'sisli', { asciiFold: false })).toBe(false)

		expect(fl.compareValues('Şişli', 'sisli')).toBe(0)
		expect(fl.compareValues('Şişli', 'sisli', { asciiFold: false })).not.toBe(0)

		expect(fl.applyOperator('==', 'Şişli', 'sisli')).toBe(true)
		expect(fl.applyOperator('==', 'Şişli', 'sisli', { asciiFold: false })).toBe(false)

		expect(fl.evaluateFilter({ city: 'sisli' } as any, { city: 'Şişli' })).toBe(true)
		expect(fl.evaluateFilter({ city: 'sisli' } as any, { city: 'Şişli' }, { asciiFold: false })).toBe(false)

		const treeNodes = [
			{ id: 1, parentId: null, city: 'Istanbul' },
			{ id: 2, parentId: 1, city: 'Şişli' },
			{ id: 3, parentId: null, city: 'Ankara' }
		]
		const treeDefault = fl.filterTreeData(treeNodes, { city: 'sisli' } as any, { idKey: 'id', parentKey: 'parentId' })
		expect(treeDefault.visibleNodes.map(n => n.id)).toEqual([1, 2])
		expect(Array.from(treeDefault.expandedNodes)).toEqual([1])

		const treeOverride = fl.filterTreeData(treeNodes, { city: 'sisli' } as any, {
			idKey: 'id',
			parentKey: 'parentId',
			normalizeOptions: { asciiFold: false }
		})
		expect(treeOverride.visibleNodes).toEqual([])
		expect(Array.from(treeOverride.expandedNodes)).toEqual([])

		const rows = [{ city: 'Şişli' }, { city: 'Ankara' }]
		expect(fl.filterData(rows, { city: 'sisli' } as any).results).toEqual([{ city: 'Şişli' }])
		expect(fl.filterData(rows, { city: 'sisli' } as any, { normalizeOptions: { asciiFold: false } }).results).toEqual([])
	})
})
