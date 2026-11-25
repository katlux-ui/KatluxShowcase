import { describe, it, expect } from 'vitest'
import {
	aadToBytes,
	combineCiphertextAndTag,
	serializePlaintextToBytes,
	parseDecryptedJsonSafely,
	normalizeDecryptError
} from '../../services/EncryptionProvider/encryptionHelpers'

describe('encryptionHelpers branch coverage', () => {
	it('aadToBytes handles undefined, string, Uint8Array, ArrayBufferView, and ArrayBuffer', () => {
		expect(aadToBytes(undefined)).toBeUndefined()
		expect(aadToBytes('')).toBeUndefined()
		expect(aadToBytes('abc')).toEqual(new TextEncoder().encode('abc'))
		expect(aadToBytes(new Uint8Array([1, 2]))).toEqual(new Uint8Array([1, 2]))
		expect(aadToBytes(new Uint16Array([1]).buffer)).toEqual(new Uint8Array([1, 0]))
		expect(aadToBytes(new Uint8Array(0))).toBeUndefined()
	})

	it('combineCiphertextAndTag handles string/Uint8Array, missing tag, and invalid tag length', () => {
		const ct = new Uint8Array([1, 2, 3])
		expect(combineCiphertextAndTag(ct)).toEqual(ct)

		const tag16 = new Uint8Array(16).fill(9)
		const combined = combineCiphertextAndTag(ct, tag16)
		expect(combined).toHaveLength(19)

		expect(() => combineCiphertextAndTag(ct, new Uint8Array(8))).toThrow(/Authentication tag must be exactly 16 bytes/)
	})

	it('serializePlaintextToBytes and parseDecryptedJsonSafely handle valid and malformed JSON', () => {
		const bytes = serializePlaintextToBytes({ a: 1 })
		expect(parseDecryptedJsonSafely(bytes)).toEqual({ a: 1 })

		const badBytes = new TextEncoder().encode('{bad json')
		expect(() => parseDecryptedJsonSafely(badBytes, 'TestProv')).toThrow(/\[TestProv\] Decryption failed: Malformed JSON payload\./)
	})

	it('normalizeDecryptError preserves tagged errors and sanitizes SyntaxError', () => {
		const syn = new SyntaxError('unexpected token')
		expect(normalizeDecryptError(syn, 'TestProv').message).toBe('[TestProv] Decryption failed: Malformed JSON payload.')

		const tagged = new Error('[TestProv] custom error')
		expect(normalizeDecryptError(tagged, 'TestProv')).toBe(tagged)

		const generic = new Error('raw error')
		expect(normalizeDecryptError(generic, 'TestProv', 'fallback').message).toContain('raw error')
	})
})
