import { describe, it, expect } from 'vitest'
import {
	aadToBytes,
	combineCiphertextAndTag,
	serializePlaintextToBytes,
	parseDecryptedJsonSafely,
	clonePreservingProto,
	hasArrayUnencryptedField,
	normalizeDecryptError,
} from '../../services/EncryptionProvider/encryptionHelpers'

describe('encryptionHelpers — branch coverage', () => {
	it('aadToBytes handles undefined, string, Uint8Array, ArrayBufferView, ArrayBuffer, and empty', () => {
		expect(aadToBytes(undefined)).toBeUndefined()
		expect(aadToBytes('')).toBeUndefined()
		expect(aadToBytes('aad-str')).toBeInstanceOf(Uint8Array)
		expect(aadToBytes(new Uint8Array([1, 2]))).toEqual(new Uint8Array([1, 2]))
		expect(aadToBytes(new DataView(new ArrayBuffer(3)) as any)).toBeInstanceOf(Uint8Array)
		expect(aadToBytes(new ArrayBuffer(4))).toBeInstanceOf(Uint8Array)
		expect(aadToBytes(new ArrayBuffer(0))).toBeUndefined()
	})

	it('combineCiphertextAndTag handles missing tag, valid tag, and invalid tag length', () => {
		const ct = new Uint8Array([1, 2, 3])
		expect(combineCiphertextAndTag(ct)).toEqual(ct)

		const tag = new Uint8Array(16).fill(9)
		const combined = combineCiphertextAndTag(ct, tag, 16)
		expect(combined.length).toBe(19)

		expect(() => combineCiphertextAndTag(ct, new Uint8Array(8), 16, 'TestProv')).toThrow(
			'[TestProv] Authentication tag must be exactly 16 bytes for AES-256-GCM'
		)
	})

	it('serializePlaintextToBytes and parseDecryptedJsonSafely handle valid and malformed JSON', () => {
		const bytes = serializePlaintextToBytes({ a: 1 })
		expect(parseDecryptedJsonSafely(bytes)).toEqual({ a: 1 })
		expect(bytes.every(b => b === 0)).toBe(true)

		const badBytes = new TextEncoder().encode('{bad-json')
		expect(() => parseDecryptedJsonSafely(badBytes.buffer, 'TestProv')).toThrow(
			'[TestProv] Decryption failed: Malformed JSON payload.'
		)
	})

	it('clonePreservingProto, hasArrayUnencryptedField, and normalizeDecryptError cover edge cases', () => {
		const obj = { a: 1, b: 'two' }
		expect(clonePreservingProto(obj)).toEqual(obj)
		const customProto = Object.assign(Object.create({ inherited: true }), { own: 1 })
		expect(clonePreservingProto(customProto).own).toBe(1)

		const isEnc = (v: any) => Boolean(v && v.__encrypted)
		expect(hasArrayUnencryptedField([{ a: 'plain' }], ['a'], isEnc)).toBe(true)
		expect(hasArrayUnencryptedField([{ a: { __encrypted: true } }], ['a'], isEnc)).toBe(false)
		expect(hasArrayUnencryptedField([], ['a'], isEnc)).toBe(false)

		const err = normalizeDecryptError(new Error('bad key'), 'TestProv')
		expect(err).toBeInstanceOf(Error)
	})
})
