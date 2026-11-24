import { describe, it, expect } from 'vitest'
import {
	isAuthOrDecryptionError,
	ERR_CRYPTO_DECRYPT_FAILED,
	ERR_AUTH_UNAUTHORIZED,
	ERR_CRYPTO_TAG_MISMATCH,
	ERR_CRYPTO_AUTH_FAILED
} from '../../services/EncryptionProvider/cryptoUtils'

describe('isAuthOrDecryptionError Error Discrimination (DEBT-024)', () => {
	it('identifies W3C WebCrypto OperationError', () => {
		const webCryptoErr = new DOMException('The operation failed for an operation-specific reason', 'OperationError')
		expect(isAuthOrDecryptionError(webCryptoErr)).toBe(true)
	})

	it('identifies standard Node.js crypto authentication failures', () => {
		const nodeErr = Object.assign(new Error('Unsupported state or unable to authenticate data'), {
			code: 'ERR_CRYPTO_OPERATION_FAILED'
		})
		expect(isAuthOrDecryptionError(nodeErr)).toBe(true)

		const opensslErr = Object.assign(new Error('bad decrypt'), {
			code: 'ERR_OSSL_EVP_BAD_DECRYPT'
		})
		expect(isAuthOrDecryptionError(opensslErr)).toBe(true)
	})

	it('identifies Katlux typed authentication and decryption error codes', () => {
		const typedCodes = [
			ERR_CRYPTO_DECRYPT_FAILED,
			ERR_AUTH_UNAUTHORIZED,
			ERR_CRYPTO_TAG_MISMATCH,
			ERR_CRYPTO_AUTH_FAILED
		]

		for (const code of typedCodes) {
			const err = Object.assign(new Error('Crypto operation failure'), { code })
			expect(isAuthOrDecryptionError(err)).toBe(true)
		}
	})

	it('recursively detects errors wrapped in err.cause', () => {
		const rootErr = Object.assign(new Error('Root tag failure'), { code: 'ERR_CRYPTO_TAG_MISMATCH' })
		const wrappedErr = new Error('Wrapper failed to process payload', { cause: rootErr })
		expect(isAuthOrDecryptionError(wrappedErr)).toBe(true)
	})

	it('does NOT falsely match generic errors containing substring "decrypt"', () => {
		const genericError1 = new Error('[CRSAEncryptionProvider] Decryption failed: TypeError: Cannot read property of undefined')
		expect(isAuthOrDecryptionError(genericError1)).toBe(false)

		const genericError2 = new Error('decryptValue failed due to invalid argument count')
		expect(isAuthOrDecryptionError(genericError2)).toBe(false)
	})

	it('does NOT falsely match generic errors containing substrings "tag", "mac", or "aad"', () => {
		const tagError = new Error('Malformed XML: unexpected closing tag </item>')
		expect(isAuthOrDecryptionError(tagError)).toBe(false)

		const macError = new Error('macOS filesystem permission denied: EACCES')
		expect(isAuthOrDecryptionError(macError)).toBe(false)

		const aadError = new Error('broadband connection refused')
		expect(isAuthOrDecryptionError(aadError)).toBe(false)
	})

	it('safely returns false for falsy or empty inputs', () => {
		expect(isAuthOrDecryptionError(null)).toBe(false)
		expect(isAuthOrDecryptionError(undefined)).toBe(false)
		expect(isAuthOrDecryptionError({})).toBe(false)
		expect(isAuthOrDecryptionError('')).toBe(false)
	})
})
