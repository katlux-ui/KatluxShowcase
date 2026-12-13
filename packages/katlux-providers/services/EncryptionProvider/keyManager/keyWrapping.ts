import { getSubtleCrypto, getRandomValues } from '../cryptoUtils'
import { toBase64, fromBase64 } from './encodingUtils'

/**
 * Wraps a target CryptoKey (e.g. an Account Symmetric Key) using a wrapping key
 * (AES-KW or RSA-OAEP).
 */
export async function wrapKey(keyToWrap: CryptoKey, wrappingKey: CryptoKey, format: KeyFormat = 'raw'): Promise<string> {
	const subtle = getSubtleCrypto()
	let wrapAlgorithm: AlgorithmIdentifier | RsaOaepParams | AesGcmParams

	if (wrappingKey.algorithm.name === 'RSA-OAEP') {
		wrapAlgorithm = { name: 'RSA-OAEP' }
	} else if (wrappingKey.algorithm.name === 'AES-KW') {
		wrapAlgorithm = 'AES-KW'
	} else if (wrappingKey.algorithm.name === 'AES-GCM') {
		const iv = getRandomValues(new Uint8Array(12))
		wrapAlgorithm = { name: 'AES-GCM', iv: iv as BufferSource }
		const wrappedBuffer = await subtle.wrapKey(format, keyToWrap, wrappingKey, wrapAlgorithm)
		const combined = new Uint8Array(iv.length + wrappedBuffer.byteLength)
		combined.set(iv, 0)
		combined.set(new Uint8Array(wrappedBuffer), iv.length)
		return toBase64(combined)
	} else {
		// Fallback to AES-KW format
		wrapAlgorithm = 'AES-KW'
	}

	const wrappedBuffer = await subtle.wrapKey(format, keyToWrap, wrappingKey, wrapAlgorithm)
	return toBase64(wrappedBuffer)
}

/**
 * Unwraps a base64-encoded wrapped key using an unwrapping key (AES-KW, AES-GCM, or RSA-OAEP).
 */
export async function unwrapKey(
	wrappedBase64: string,
	unwrappingKey: CryptoKey,
	unwrappedKeyAlgorithm: Parameters<SubtleCrypto['unwrapKey']>[4] = { name: 'AES-GCM', length: 256 },
	extractable: boolean = false,
	keyUsages: KeyUsage[] = ['encrypt', 'decrypt'],
	format: KeyFormat = 'raw'
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	const wrappedBytes = fromBase64(wrappedBase64)

	let unwrapAlgorithm: AlgorithmIdentifier | RsaOaepParams | AesGcmParams
	let bytesToUnwrap: Uint8Array = wrappedBytes

	if (unwrappingKey.algorithm.name === 'RSA-OAEP') {
		unwrapAlgorithm = { name: 'RSA-OAEP' }
	} else if (unwrappingKey.algorithm.name === 'AES-GCM') {
		if (wrappedBytes.length < 12 + 16) {
			throw new Error('[CKeyManager] Invalid wrapped AES-GCM payload: too short.')
		}
		const iv = wrappedBytes.slice(0, 12)
		bytesToUnwrap = wrappedBytes.slice(12)
		unwrapAlgorithm = { name: 'AES-GCM', iv }
	} else {
		unwrapAlgorithm = 'AES-KW'
	}

	try {
		return await subtle.unwrapKey(
			format,
			bytesToUnwrap as BufferSource,
			unwrappingKey,
			unwrapAlgorithm,
			unwrappedKeyAlgorithm,
			extractable,
			keyUsages
		)
	} finally {
		wrappedBytes.fill(0)
	}
}

/**
 * Generates a high-entropy symmetric AES-GCM Account Data Encryption Key (ADEK).
 * Designed for multi-user table and field-level encryption.
 */
export async function generateAccountDataKey(length: 128 | 192 | 256 = 256, extractable: boolean = false): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	return await subtle.generateKey(
		{ name: 'AES-GCM', length },
		extractable,
		['encrypt', 'decrypt']
	)
}

/**
 * Wraps an Account Data Encryption Key (ADEK) for a specific user using the user's public key (RSA-OAEP).
 * Returns a Base64-encoded wrapped key string suitable for storage in role-map / access tables.
 */
export async function wrapAccountKeyForUser(
	adek: CryptoKey,
	userPublicKey: CryptoKey
): Promise<string> {
	const subtle = getSubtleCrypto()
	if (userPublicKey.algorithm.name === 'RSA-OAEP') {
		const rawKey = await subtle.exportKey('raw', adek)
		try {
			const wrappedBuffer = await subtle.encrypt(
				{ name: 'RSA-OAEP' },
				userPublicKey,
				rawKey
			)
			return toBase64(wrappedBuffer)
		} finally {
			new Uint8Array(rawKey).fill(0)
		}
	}
	throw new Error(
		`[CKeyManager] Unsupported user key algorithm for wrapAccountKeyForUser: '${userPublicKey.algorithm.name}'. ` +
		`Expected 'RSA-OAEP'.`
	)
}

/**
 * Unwraps a Base64-encoded Account Data Encryption Key (ADEK) using the user's private key (RSA-OAEP).
 * Returns the restored AES-GCM CryptoKey ready for use in CWebCryptoEncryptionProvider.
 */
export async function unwrapAccountKeyForUser(
	wrappedKeyBase64: string,
	userPrivateKey: CryptoKey,
	unwrappedKeyAlgorithm: Parameters<SubtleCrypto['importKey']>[2] = { name: 'AES-GCM', length: 256 },
	extractable: boolean = false
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	if (userPrivateKey.algorithm.name === 'RSA-OAEP') {
		const wrappedBytes = fromBase64(wrappedKeyBase64)
		let unwrappedRawKey: ArrayBuffer
		try {
			unwrappedRawKey = await subtle.decrypt(
				{ name: 'RSA-OAEP' },
				userPrivateKey,
				wrappedBytes as BufferSource
			)
		} finally {
			wrappedBytes.fill(0)
		}

		try {
			return await subtle.importKey(
				'raw',
				unwrappedRawKey,
				unwrappedKeyAlgorithm,
				extractable,
				['encrypt', 'decrypt']
			)
		} finally {
			new Uint8Array(unwrappedRawKey).fill(0)
		}
	}
	throw new Error(
		`[CKeyManager] Unsupported user key algorithm for unwrapAccountKeyForUser: '${userPrivateKey.algorithm.name}'. ` +
		`Expected 'RSA-OAEP'.`
	)
}

/**
 * Wraps an HMAC blind indexing key for a specific recipient user using their RSA-OAEP public key.
 * Returns a Base64-encoded wrapped key string suitable for storage in role-map / access tables.
 */
export async function wrapHMACKeyForUser(
	hmacKey: CryptoKey,
	userPublicKey: CryptoKey
): Promise<string> {
	const subtle = getSubtleCrypto()
	if (userPublicKey.algorithm.name === 'RSA-OAEP') {
		const rawKey = await subtle.exportKey('raw', hmacKey)
		try {
			const wrappedBuffer = await subtle.encrypt(
				{ name: 'RSA-OAEP' },
				userPublicKey,
				rawKey
			)
			return toBase64(wrappedBuffer)
		} finally {
			new Uint8Array(rawKey).fill(0)
		}
	}
	throw new Error(
		`[CKeyManager] Unsupported user key algorithm for wrapHMACKeyForUser: '${userPublicKey.algorithm.name}'. ` +
		`Expected 'RSA-OAEP'.`
	)
}

/**
 * Unwraps a Base64-encoded HMAC key using a recipient's RSA-OAEP private key.
 * Restores the CryptoKey configured for HMAC signing and verification in search indexing.
 */
export async function unwrapHMACKeyForUser(
	wrappedKeyBase64: string,
	userPrivateKey: CryptoKey,
	hash: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256',
	extractable: boolean = false
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	if (userPrivateKey.algorithm.name === 'RSA-OAEP') {
		const wrappedBytes = fromBase64(wrappedKeyBase64)
		let unwrappedRawKey: ArrayBuffer
		try {
			unwrappedRawKey = await subtle.decrypt(
				{ name: 'RSA-OAEP' },
				userPrivateKey,
				wrappedBytes as BufferSource
			)
		} finally {
			wrappedBytes.fill(0)
		}

		try {
			return await subtle.importKey(
				'raw',
				unwrappedRawKey,
				{ name: 'HMAC', hash: { name: hash } },
				extractable,
				['sign', 'verify']
			)
		} finally {
			new Uint8Array(unwrappedRawKey).fill(0)
		}
	}
	throw new Error(
		`[CKeyManager] Unsupported user key algorithm for unwrapHMACKeyForUser: '${userPrivateKey.algorithm.name}'. ` +
		`Expected 'RSA-OAEP'.`
	)
}

/**
 * Atomically re-wraps an Account Data Encryption Key (ADEK) for a new recipient
 * without exposing the raw extractable symmetric key to caller application code.
 *
 * @param wrappedKeyBase64 - The existing ADEK envelope wrapped with current user's public key
 * @param myPrivateKey - Current user's RSA-OAEP private key
 * @param recipientPublicKey - New recipient's RSA-OAEP public key
 * @returns Base64-encoded wrapped key envelope for the recipient
 */
export async function rewrapAccountKeyForUser(
	wrappedKeyBase64: string,
	myPrivateKey: CryptoKey,
	recipientPublicKey: CryptoKey
): Promise<string> {
	const subtle = getSubtleCrypto()

	if (
		!myPrivateKey ||
		!myPrivateKey.algorithm ||
		myPrivateKey.algorithm.name !== 'RSA-OAEP' ||
		!recipientPublicKey ||
		!recipientPublicKey.algorithm ||
		recipientPublicKey.algorithm.name !== 'RSA-OAEP'
	) {
		throw new Error(`[CKeyManager] rewrapAccountKeyForUser requires RSA-OAEP keys.`)
	}

	if (myPrivateKey.type === 'public' || recipientPublicKey.type === 'private') {
		throw new Error(
			`[CKeyManager] rewrapAccountKeyForUser requires an RSA-OAEP private key for decryption and an RSA-OAEP public key for encryption.`
		)
	}

	const wrappedBytes = fromBase64(wrappedKeyBase64)
	let rawKeyBuffer: ArrayBuffer | undefined

	try {
		// 1. Decrypt raw ADEK bytes using current user's private key
		rawKeyBuffer = await subtle.decrypt(
			{ name: 'RSA-OAEP' },
			myPrivateKey,
			wrappedBytes as BufferSource
		)

		// 2. Immediately re-encrypt raw bytes using recipient's public key
		const rewrappedBuffer = await subtle.encrypt(
			{ name: 'RSA-OAEP' },
			recipientPublicKey,
			rawKeyBuffer
		)

		return toBase64(rewrappedBuffer)
	} finally {
		// 3. Guarantee memory zeroization of raw intermediate key material
		wrappedBytes.fill(0)
		if (rawKeyBuffer) {
			new Uint8Array(rawKeyBuffer).fill(0)
		}
	}
}

