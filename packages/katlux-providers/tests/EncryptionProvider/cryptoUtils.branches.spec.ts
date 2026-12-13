import { describe, it, expect, vi } from 'vitest'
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
	it('canonicalizeJson produces deterministic canonical JSON for primitives, arrays, null, and nested objects', () => {
		expect(canonicalizeJson(null)).toBe('null')
		expect(canonicalizeJson(42)).toBe('42')
		expect(canonicalizeJson('hi')).toBe('"hi"')
		expect(canonicalizeJson([2, 1])).toBe('[2,1]')
		expect(canonicalizeJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}')
		expect(canonicalizeJson({ z: undefined, b: 2, a: 1 })).toBe('{"a":1,"b":2}')
	})

	it('getSafeKeyIdentifier hashes strings/buffers without leaking raw material and tracks objects by identity', () => {
		const s1 = getSafeKeyIdentifier('secret')
		const s2 = getSafeKeyIdentifier('secret')
		const s3 = getSafeKeyIdentifier('other-secret')
		expect(s1).toMatch(/^h_/)
		expect(s1).toBe(s2)
		expect(s1).not.toBe(s3)
		expect(s1).not.toContain('secret')

		const bytes = new Uint8Array([1, 2, 3])
		const idUint8 = getSafeKeyIdentifier(bytes)
		const idBuf = getSafeKeyIdentifier(bytes.buffer)
		const idDiffBytes = getSafeKeyIdentifier(new Uint8Array([1, 2, 4]))
		expect(idUint8).toMatch(/^b_/)
		expect(idUint8).toBe(idBuf)
		expect(idUint8).not.toBe(idDiffBytes)

		const keyObjA = { k: 1 }
		const keyObjB = { k: 1 }
		const idObjA = getSafeKeyIdentifier(keyObjA)
		expect(idObjA).toMatch(/^__key_\d+__$/)
		expect(getSafeKeyIdentifier(keyObjA)).toBe(idObjA)
		expect(getSafeKeyIdentifier(keyObjB)).not.toBe(idObjA)

		expect(getSafeKeyIdentifier(null)).toBe('__default__')
		expect(getSafeKeyIdentifier(undefined)).toBe('__default__')
	})

	it('LRU cache helpers evict least-recently-used entry, invoke onEvict, and refresh recency on read', () => {
		const map = new Map<string, number>()
		const onEvict = vi.fn()
		for (let i = 0; i < 5; i++) {
			setLruCacheEntry(map, `k${i}`, i, 3, onEvict)
		}
		expect(map.size).toBe(3)
		expect(Array.from(map.keys())).toEqual(['k2', 'k3', 'k4'])
		expect(onEvict).toHaveBeenNthCalledWith(1, 'k0', 0)
		expect(onEvict).toHaveBeenNthCalledWith(2, 'k1', 1)
		expect(getLruCacheEntry(map, 'k0')).toBeUndefined()

		// Reading k2 moves it to most-recently-used so inserting k5 evicts k3 instead
		expect(getLruCacheEntry(map, 'k2')).toBe(2)
		setLruCacheEntry(map, 'k5', 5, 3, onEvict)
		expect(Array.from(map.keys())).toEqual(['k4', 'k2', 'k5'])
		expect(onEvict).toHaveBeenNthCalledWith(3, 'k3', 3)
		expect(getLruCacheEntry(map, 'k3')).toBeUndefined()
	})

	it('assertMaxAllowedIterations enforces ceiling and AAD helpers produce collision-free canonical framing', () => {
		expect(() => assertMaxAllowedIterations(1000)).not.toThrow()
		expect(() => assertMaxAllowedIterations(100_000_000)).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

		expect(escapeAadComponent('a|b:c=d,e%f')).toBe('a%7Cb%3Ac%3Dd%2Ce%25f')

		const aad = buildCanonicalFieldAad({
			data: { id: 1, tenant: 'org|1', count: 7, empty: null },
			field: 'email',
			baseAad: 'users:v1',
			explicitAad: 'op=write',
			aadFields: ['tenant', 'count', 'empty']
		})
		expect(aad).toBe('aad:users%3Av1|opt:op%3Dwrite|record:1|ctx:count=n:7,empty=null:,tenant=s:org%7C1|field:email')

		// Custom getRowId overrides default id extraction
		const customIdAad = buildCanonicalFieldAad({
			data: { id: 1, pk: 'row:9' },
			field: 'note',
			getRowId: r => r.pk
		})
		expect(customIdAad).toBe('aad:|record:row%3A9|field:note')
	})
})

