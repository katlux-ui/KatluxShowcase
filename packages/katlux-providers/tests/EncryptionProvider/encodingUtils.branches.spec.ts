import { describe, it, expect } from 'vitest'
import {
	toBase64,
	fromBase64,
	randomBytes,
	resolveSalt
} from '../../services/EncryptionProvider/keyManager/encodingUtils'

describe('encodingUtils branch coverage', () => {
	it('toBase64 and fromBase64 encode exact RFC 4648 vectors, handle Base64URL/subarrays, and reject invalid input', () => {
		const vector = new Uint8Array([0, 1, 2, 253, 254, 255])
		expect(toBase64(vector)).toBe('AAEC/f7/')
		expect(fromBase64('AAEC/f7/')).toEqual(vector)
		// Base64URL alphabet (- and _) and whitespace stripping without padding
		expect(fromBase64(' AAEC_f7_ \n')).toEqual(vector)
		expect(fromBase64('YQ')).toEqual(new Uint8Array([97]))
		expect(fromBase64('   ')).toEqual(new Uint8Array(0))

		// Subarray with non-zero byteOffset encodes only its slice
		const parent = new Uint8Array([99, 0, 1, 2, 88])
		const sub = parent.subarray(1, 4)
		expect(toBase64(sub)).toBe('AAEC')

		// Random bytes round-trip and ArrayBuffer parity
		const bytes = randomBytes(16)
		const otherBytes = randomBytes(16)
		expect(bytes).toHaveLength(16)
		expect(bytes).not.toEqual(otherBytes)
		const b64 = toBase64(bytes)
		expect(fromBase64(b64)).toEqual(bytes)
		expect(toBase64(bytes.buffer as ArrayBuffer)).toBe(b64)

		expect(() => fromBase64(123 as any)).toThrow(/Invalid base64 input/)
		expect(() => fromBase64('not!valid@base64')).toThrow(/Invalid base64 string/)
	})

	it('resolveSalt deterministically decodes binary, base64-prefixed, padded base64, and UTF-8 salts', () => {
		const raw = new Uint8Array([10, 20, 30, 40])
		expect(resolveSalt(raw)).toEqual(raw)
		expect(resolveSalt(raw.buffer)).toEqual(raw)
		expect(resolveSalt('base64:ChQeKA==')).toEqual(raw)
		expect(resolveSalt('ChQeKA==')).toEqual(raw)
		expect(resolveSalt('my-utf8-salt')).toEqual(new TextEncoder().encode('my-utf8-salt'))

		// Empty / undefined inputs fall back to 16-byte random salt
		expect(resolveSalt(undefined)).toHaveLength(16)
		expect(resolveSalt('   ')).toHaveLength(16)
		expect(resolveSalt(new Uint8Array(0))).toHaveLength(16)
	})
})

