import { describe, it, expect } from 'vitest'
import {
	isEncryptedPayload,
	extractFilterFieldNames,
	compareContains,
	compareIn,
	compareEqual
} from './filterLogic'

describe('filterLogic branch coverage', () => {
	it('isEncryptedPayload detects __encrypted flag', () => {
		expect(isEncryptedPayload(null)).toBe(false)
		expect(isEncryptedPayload('str')).toBe(false)
		expect(isEncryptedPayload({ __encrypted: false })).toBe(false)
		expect(isEncryptedPayload({ __encrypted: true })).toBe(true)
	})

	it('extractFilterFieldNames walks nested and/or/nand/nor/not/field/object', () => {
		expect(extractFilterFieldNames(null)).toEqual([])
		const fields = extractFilterFieldNames({
			and: [
				{ field: 'a', operator: 'eq', value: 1 },
				{ or: [{ nand: [{ nor: [{ not: { field: 'b' } }] }] }] },
				{ field: [{ field: 'c' }, { field: { d: 'x' } }] },
				{ field: { operator: 'eq', field: 'e' } },
				{ f: 'val', operator: 'eq', active: true }
			]
		})
		expect(fields).toEqual(expect.arrayContaining(['a', 'b', 'c', 'd', 'e', 'f']))
	})

	it('compareContains handles empty, null, encrypted, arrays, and normalized strings', () => {
		expect(compareContains('hello', '')).toBe(true)
		expect(compareContains(null, 'a')).toBe(false)
		expect(compareContains({ __encrypted: true }, 'a')).toBe(false)
		expect(compareContains('a', { __encrypted: true })).toBe(false)
		expect(compareContains(['foo', 'bar'], 'ba')).toBe(true)
		expect(compareContains('hello world', ['xyz', 'wor'])).toBe(true)
		expect(compareContains('Café', 'cafe', { asciiFold: true })).toBe(true)
	})

	it('compareIn handles null, encrypted, Array, Set, string, and primitive', () => {
		expect(compareIn('a', null)).toBe(false)
		expect(compareIn({ __encrypted: true }, ['a'])).toBe(false)
		expect(compareIn(['a', 'b'], ['b', 'c'])).toBe(true)
		expect(compareIn('a', ['a', 'b'])).toBe(true)
		expect(compareIn(['x'], new Set(['x', 'y']))).toBe(true)
		expect(compareIn('X', new Set(['x']))).toBe(true)
		expect(compareIn('z', new Set(['x']))).toBe(false)
		expect(compareIn('hello', 'ell')).toBe(true)
		expect(compareIn(['a', 'b'], 123)).toBe(false)
		expect(compareIn(5, 5)).toBe(true)
	})

	it('compareEqual handles encrypted, null/undefined, string/number/boolean/mixed', () => {
		expect(compareEqual({ __encrypted: true }, 'a')).toBe(false)
		expect(compareEqual('a', { __encrypted: true })).toBe(false)
		expect(compareEqual(null, undefined)).toBe(false)
		expect(compareEqual(null, null)).toBe(true)
		expect(compareEqual('ABC', 'abc')).toBe(true)
		expect(compareEqual(42, 42)).toBe(true)
		expect(compareEqual(true, false)).toBe(false)
		expect(compareEqual(42, '42')).toBe(true)
		expect(compareEqual({}, {})).toBe(false)
	})

	it('filterData and useFilterLogic cover inactive, treeOptions, rowEvaluator, encrypted warning, and helpers', async () => {
		const { filterData, useFilterLogic } = await import('./filterLogic')
		const data = [{ id: 1, name: 'Alice' }, null, { id: 2, name: 'Bob' }]
		expect(filterData(data, { active: false, rules: [] }).results).toHaveLength(3)
		expect(filterData(data, { active: true, rules: [] }, { rowEvaluator: (r: any) => r.id === 2 }).results).toEqual([{ id: 2, name: 'Bob' }])

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		filterData([{ id: 1, name: { __katluxEncrypted: true, v: 1, alg: 'AES-CBC', iv: 'a', ct: 'b' } }], {
			active: true,
			logic: 'AND',
			rules: [{ field: 'name', operator: 'eq', value: 'Alice' }],
		})
		warnSpy.mockRestore()

		const treeRes = filterData(
			[{ id: 1, parentId: null, name: 'Root' }, { id: 2, parentId: 1, name: 'Child' }],
			{ active: true, logic: 'AND', rules: [{ field: 'name', operator: 'eq', value: 'Child' }] },
			{ treeOptions: { idKey: 'id', parentKey: 'parentId' } }
		)
		expect(treeRes.results).toBeDefined()

		const api = useFilterLogic({ caseSensitive: false })
		expect(api.compareEqual('A', 'a')).toBe(true)
		expect(api.compareIn('a', ['a', 'b'])).toBe(true)
		expect(api.compareContains('hello', 'ell')).toBe(true)
		expect(api.compareValues(5, 3)).toBeGreaterThan(0)
		expect(api.applyOperator('eq', 'A', 'a')).toBe(true)
		expect(api.evaluateFilter({ operator: '==', field: { name: 'alice' } }, { name: 'Alice' })).toBe(true)
		expect(api.filterTreeData([{ id: 1, parentId: null, name: 'R' }], { operator: '==', field: { name: 'R' } } as any, { idKey: 'id', parentKey: 'parentId' }).visibleNodes).toHaveLength(1)
		expect(api.filterData([{ name: 'Alice' }], { operator: '==', field: { name: 'Alice' } } as any).results).toHaveLength(1)
	})
})
