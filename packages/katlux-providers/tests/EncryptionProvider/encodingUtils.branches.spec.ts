import { describe, it, expect } from 'vitest'
import {
	toBase64,
	fromBase64,
	randomBytes
} from '../../services/EncryptionProvider/keyManager/encodingUtils'

describe('encodingUtils branch coverage', () => {
	it('toBase64 and fromBase64 round-trip Uint8Array and ArrayBuffer', () => {
		const bytes = randomBytes(16)
		const b64 = toBase64(bytes)
		expect(fromBase64(b64)).toEqual(bytes)
		expect(toBase64(bytes.buffer as ArrayBuffer)).toBe(b64)
	})
})

