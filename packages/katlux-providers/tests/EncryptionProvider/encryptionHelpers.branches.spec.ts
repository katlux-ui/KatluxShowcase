import { describe, it, expect } from 'vitest'
import {
	aadToBytes,
	combineCiphertextAndTag,
	serializePlaintextToBytes,
	parseDecryptedJsonSafely,
	normalizeDecryptError
} from '../../services/EncryptionProvider/encryptionHelpers'
import { toBase64 } from '../../services/EncryptionProvider/keyManager/encodingUtils'

describe('encryptionHelpers branch coverage', () => {
	it('aadToBytes handles undefined, string, Uint8Array, ArrayBufferView with offset, and ArrayBuffer', () => {
		expect(aadToBytes(undefined)).toBeUndefined()
		expect(aadToBytes('')).toBeUndefined()
		expect(aadToBytes('abc')).toEqual(new TextEncoder().encode('abc'))
		expect(aadToBytes(new Uint8Array([1, 2]))).toEqual(new Uint8Array([1, 2]))

		const backing = new Uint8Array([9, 10, 20, 30, 8])
		const view = new DataView(backing.buffer, 1, 3)
		expect(aadToBytes(view as any)).toEqual(new Uint8Array([10, 20, 30]))
		expect(aadToBytes(new Uint8Array([4, 5]).buffer)).toEqual(new Uint8Array([4, 5]))
		expect(aadToBytes(new Uint8Array(0))).toBeUndefined()
	})

	it('combineCiphertextAndTag concatenates exact bytes from Uint8Array or Base64 and validates tag length', () => {
		const ct = new Uint8Array([1, 2, 3])
		expect(combineCiphertextAndTag(ct)).toEqual(ct)

		const tag16 = new Uint8Array(16).fill(9)
		const combined = combineCiphertextAndTag(ct, tag16)
		expect(combined).toHaveLength(19)
		expect(combined.slice(0, 3)).toEqual(ct)
		expect(combined.slice(3)).toEqual(tag16)

		const combinedFromBase64 = combineCiphertextAndTag(toBase64(ct), toBase64(tag16))
		expect(combinedFromBase64).toEqual(combined)

		expect(() => combineCiphertextAndTag(ct, new Uint8Array(8), 16, 'TestProv')).toThrow(
			'[TestProv] Authentication tag must be exactly 16 bytes for AES-256-GCM'
		)
	})

	it('serializePlaintextToBytes and parseDecryptedJsonSafely round-trip JSON, zero plaintext buffers, and sanitize errors', () => {
		const bytes = serializePlaintextToBytes({ a: 1 })
		expect(parseDecryptedJsonSafely(bytes)).toEqual({ a: 1 })
		// Plaintext buffer must be zeroed after decoding
		expect(bytes.every(b => b === 0)).toBe(true)

		const badBytes = new TextEncoder().encode('{bad json')
		expect(() => parseDecryptedJsonSafely(badBytes, 'TestProv')).toThrow(
			'[TestProv] Decryption failed: Malformed JSON payload.'
		)
		expect(badBytes.every(b => b === 0)).toBe(true)
	})

	it('normalizeDecryptError preserves tagged errors, sanitizes SyntaxError, and wraps generic/empty errors with cause', () => {
		const syn = new SyntaxError('unexpected token')
		const normalizedSyn = normalizeDecryptError(syn, 'TestProv')
		expect(normalizedSyn).toBeInstanceOf(SyntaxError)
		expect(normalizedSyn.message).toBe('[TestProv] Decryption failed: Malformed JSON payload.')
		// Already-sanitized SyntaxError is returned as-is
		expect(normalizeDecryptError(normalizedSyn, 'TestProv')).toBe(normalizedSyn)

		const tagged = new Error('[TestProv] custom error')
		expect(normalizeDecryptError(tagged, 'TestProv')).toBe(tagged)

		const baseTagged = new Error('[AEncryptionProvider] base error')
		expect(normalizeDecryptError(baseTagged, 'TestProv')).toBe(baseTagged)

		const generic = Object.assign(new Error('raw error'), { name: 'OperationError', code: 'ERR_AUTH' })
		const wrapped = normalizeDecryptError(generic, 'TestProv', 'fallback')
		expect(wrapped.message).toBe('[TestProv] Decryption failed: raw error')
		expect(wrapped.name).toBe('OperationError')
		expect((wrapped as any).code).toBe('ERR_AUTH')
		expect((wrapped as any).cause).toBe(generic)

		const fallbackWrapped = normalizeDecryptError({}, 'TestProv', 'custom fallback')
		expect(fallbackWrapped.message).toBe('[TestProv] Decryption failed: custom fallback')
	})
})
