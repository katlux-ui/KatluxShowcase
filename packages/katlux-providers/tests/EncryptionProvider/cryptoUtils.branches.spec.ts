import { describe, it, expect } from 'vitest'
import {
	canonicalizeJson,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	assertMaxAllowedIterations,
	escapeAadComponent,
	buildCanonicalFieldAad
} from '../../services/EncryptionProvider/cryptoUtils'

describe('cryptoUtils branch coverage', () => {
	it('canonicalizeJson handles primitives, arrays, null, and nested objects', () => {
		expect(canonicalizeJson(null)).toBe('null')
		expect(canonicalizeJson(42)).toBe('42')
		expect(canonicalizeJson('hi')).toBe('"hi"')
		expect(canonicalizeJson([2, 1])).toBe('[2,1]')
		expect(canonicalizeJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}')
	})

	it('getSafeKeyIdentifier handles string, Uint8Array, and ArrayBuffer', () => {
		expect(getSafeKeyIdentifier('secret')).toBeTruthy()
		expect(getSafeKeyIdentifier(new Uint8Array([1, 2, 3]))).toBeTruthy()
		expect(getSafeKeyIdentifier(new Uint8Array([1, 2, 3]).buffer)).toBeTruthy()
	})

	it('LRU cache helpers evict oldest when full', () => {
		const map = new Map<string, number>()
		for (let i = 0; i < 5; i++) {
			setLruCacheEntry(map, `k${i}`, i, 3)
		}
		expect(map.size).toBeLessThanOrEqual(3)
		expect(getLruCacheEntry(map, 'k4')).toBe(4)
		expect(getLruCacheEntry(map, 'k0')).toBeUndefined()
	})

	it('assertMaxAllowedIterations and AAD helpers', () => {
		expect(() => assertMaxAllowedIterations(1000)).not.toThrow()
		expect(() => assertMaxAllowedIterations(100_000_000)).toThrow()
		expect(escapeAadComponent('a|b:c')).toBeTruthy()
		expect(buildCanonicalFieldAad({ rowId: 1, field: 'email', kid: 'k1' } as any)).toContain('email')
	})
})

