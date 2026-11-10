import { getRandomValues, textEncoder, toBase64 as cryptoUtilsToBase64 } from '../cryptoUtils'

/**
 * Generates a cryptographically secure random byte buffer of the specified length.
 */
export function randomBytes(length: number): Uint8Array {
	const bytes = new Uint8Array(length)
	return getRandomValues(bytes)
}

/**
 * Converts an ArrayBuffer or Uint8Array into a Base64-encoded string.
 */
export function toBase64(buffer: ArrayBuffer | Uint8Array): string {
	return cryptoUtilsToBase64(buffer)
}

/**
 * Converts a Base64 or Base64URL-encoded string back into a Uint8Array.
 * Normalizes URL-safe characters and padding, strictly validating against the Base64 alphabet.
 */
export function fromBase64(base64: string): Uint8Array {
	if (typeof base64 !== 'string') {
		throw new Error('[CKeyManager] Invalid base64 input: expected string')
	}
	const cleaned = base64.replace(/\s+/g, '')
	if (!cleaned) return new Uint8Array(0)
	const normalized = cleaned.replace(/-/g, '+').replace(/_/g, '/')
	const padded = normalized.padEnd(normalized.length + (4 - (normalized.length % 4)) % 4, '=')
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(padded)) {
		throw new Error('[CKeyManager] Invalid base64 string')
	}
	if (typeof Buffer !== 'undefined') {
		const buf = Buffer.from(padded, 'base64')
		const arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
		return new Uint8Array(arrayBuf)
	}
	const binary = atob(padded)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

/**
 * Deterministically resolves a salt from Uint8Array, ArrayBuffer, Base64/Base64URL string, or raw text string.
 * Guarantees 100% identical salt byte resolution between Node.js and Browser environments.
 */
export function resolveSalt(salt?: Uint8Array | ArrayBuffer | string): Uint8Array {
	if (!salt) return randomBytes(16)
	if (ArrayBuffer.isView(salt)) {
		return salt.byteLength > 0
			? new Uint8Array(salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength))
			: randomBytes(16)
	}
	if (salt instanceof ArrayBuffer) {
		return salt.byteLength > 0 ? new Uint8Array(salt.slice(0)) : randomBytes(16)
	}
	if (typeof salt === 'string') {
		const trimmed = salt.trim()
		if (!trimmed) return randomBytes(16)
		if (trimmed.startsWith('base64:')) {
			return fromBase64(trimmed.slice(7))
		}
		// Only attempt Base64 decode if explicitly prefixed or if it has valid Base64 characters and standard padding '='
		if (trimmed.endsWith('=') && /^[A-Za-z0-9+/]+={1,2}$/.test(trimmed)) {
			try {
				const decoded = fromBase64(trimmed)
				if (decoded.byteLength > 0) return decoded
			} catch {
				// Fall through to UTF-8
			}
		}
		const encoded = textEncoder.encode(trimmed)
		return encoded.byteLength > 0 ? encoded : randomBytes(16)
	}
	return randomBytes(16)
}

