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
})
