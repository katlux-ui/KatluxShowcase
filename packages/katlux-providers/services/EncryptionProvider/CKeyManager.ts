import type {
	IKeyPair,
	IKDFOptions,
	IHKDFFromSecretOptions,
	IAccessGrant,
	ISignedGrant,
	IVerifyGrantOptions,
	IDomainDerivedKeys,
	IDeriveAuthAndEncryptionOptions
} from './types'
import { getSubtleCrypto, getRandomValues, resolveInfoBytes, textEncoder, toBase64, canonicalizeJson } from './cryptoUtils'

/**
 * Static cryptographic key lifecycle management utility.
 * Provides key generation, JWK import/export, key wrapping (AES-KW / RSA-OAEP),
 * and standard Key Derivation Functions (PBKDF2 / HKDF).
 */
export class CKeyManager {
	// ── Binary & Encoding Utilities ──────────────────────────────────────────

	/**
	 * Generates a cryptographically secure random byte buffer of the specified length.
	 */
	static randomBytes(length: number): Uint8Array {
		const bytes = new Uint8Array(length)
		return getRandomValues(bytes)
	}

	/**
	 * Converts an ArrayBuffer or Uint8Array into a Base64-encoded string.
	 */
	static toBase64(buffer: ArrayBuffer | Uint8Array): string {
		return toBase64(buffer)
	}

	/**
	 * Converts a Base64 or Base64URL-encoded string back into a Uint8Array.
	 * Normalizes URL-safe characters and padding, strictly validating against the Base64 alphabet.
	 */
	static fromBase64(base64: string): Uint8Array {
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
	static resolveSalt(salt?: Uint8Array | ArrayBuffer | string): Uint8Array {
		if (!salt) return CKeyManager.randomBytes(16)
		if (ArrayBuffer.isView(salt)) {
			return salt.byteLength > 0
				? new Uint8Array(salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength))
				: CKeyManager.randomBytes(16)
		}
		if (salt instanceof ArrayBuffer) {
			return salt.byteLength > 0 ? new Uint8Array(salt.slice(0)) : CKeyManager.randomBytes(16)
		}
		if (typeof salt === 'string') {
			const trimmed = salt.trim()
			if (!trimmed) return CKeyManager.randomBytes(16)
			if (trimmed.startsWith('base64:')) {
				return CKeyManager.fromBase64(trimmed.slice(7))
			}
			// Only attempt Base64 decode if explicitly prefixed or if it has valid Base64 characters and standard padding '='
			if (trimmed.endsWith('=') && /^[A-Za-z0-9+/]+={1,2}$/.test(trimmed)) {
				try {
					const decoded = CKeyManager.fromBase64(trimmed)
					if (decoded.byteLength > 0) return decoded
				} catch {
					// Fall through to UTF-8
				}
			}
			const encoded = textEncoder.encode(trimmed)
			return encoded.byteLength > 0 ? encoded : CKeyManager.randomBytes(16)
		}
		return CKeyManager.randomBytes(16)
	}


	// ── Symmetric Key Management ─────────────────────────────────────────────

	/**
	 * Generates a random AES CryptoKey suitable for AES-GCM or AES-CBC.
	 *
	 * E2EE Threat Model Note: Focuses on protecting GDPR/tenant data against database and
	 * server-side leaks. Keys remain extractable by default to enable role-based key sharing,
	 * wrapping, and transfer between authorized client sessions in multi-user SaaS apps.
	 * Client-side malware/trojan protection is out of scope.
	 */
	static async generateAESKey(
		length: 128 | 256 = 256,
		algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM',
		extractable: boolean = true
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		const usages: KeyUsage[] = algorithm === 'AES-KW' ? ['wrapKey', 'unwrapKey'] : ['encrypt', 'decrypt']
		return await subtle.generateKey(
			{ name: algorithm, length },
			extractable,
			usages
		)
	}

	/**
	 * Exports an AES CryptoKey as a raw base64 string.
	 */
	static async exportAESKey(key: CryptoKey): Promise<string> {
		const subtle = getSubtleCrypto()
		const raw = await subtle.exportKey('raw', key)
		try {
			return CKeyManager.toBase64(raw)
		} finally {
			new Uint8Array(raw).fill(0)
		}
	}

	/**
	 * Imports an AES CryptoKey from a raw base64 string.
	 */
	static async importAESKey(
		base64: string,
		algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM',
		extractable: boolean = false
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		const rawBytes = CKeyManager.fromBase64(base64)
		if (rawBytes.length !== 16 && rawBytes.length !== 24 && rawBytes.length !== 32) {
			rawBytes.fill(0)
			throw new Error(`[CKeyManager] Invalid AES key length: expected 16, 24, or 32 bytes (128, 192, or 256 bits), got ${rawBytes.length} bytes.`)
		}
		const usages: KeyUsage[] = algorithm === 'AES-KW' ? ['wrapKey', 'unwrapKey'] : ['encrypt', 'decrypt']
		try {
			return await subtle.importKey(
				'raw',
				rawBytes as BufferSource,
				{ name: algorithm },
				extractable,
				usages
			)
		} finally {
			rawBytes.fill(0)
		}
	}

	// ── Asymmetric Key Pair Management ───────────────────────────────────────

	/**
	 * Generates an RSA-OAEP public/private key pair (2048 or 4096 bits).
	 */
	static async generateRSAKeyPair(
		bits: 2048 | 4096 = 4096,
		hash: 'SHA-256' | 'SHA-512' = 'SHA-256',
		extractable: boolean = true
	): Promise<IKeyPair> {
		const subtle = getSubtleCrypto()
		const pair = (await subtle.generateKey(
			{
				name: 'RSA-OAEP',
				modulusLength: bits,
				publicExponent: new Uint8Array([1, 0, 1]),
				hash
			},
			extractable,
			['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
		)) as CryptoKeyPair

		return {
			publicKey: pair.publicKey,
			privateKey: pair.privateKey
		}
	}

	/**
	 * Generates an ECDH public/private key pair for elliptic curve Diffie-Hellman.
	 */
	static async generateECDHKeyPair(
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		extractable: boolean = true
	): Promise<IKeyPair> {
		const subtle = getSubtleCrypto()
		const pair = (await subtle.generateKey(
			{
				name: 'ECDH',
				namedCurve: curve
			},
			extractable,
			['deriveKey', 'deriveBits']
		)) as CryptoKeyPair

		return {
			publicKey: pair.publicKey,
			privateKey: pair.privateKey
		}
	}

	/**
	 * Exports a public CryptoKey to a portable JsonWebKey (JWK).
	 */
	static async exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
		const subtle = getSubtleCrypto()
		return await subtle.exportKey('jwk', key)
	}

	/**
	 * Exports a private CryptoKey to a portable JsonWebKey (JWK).
	 */
	static async exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
		const subtle = getSubtleCrypto()
		return await subtle.exportKey('jwk', key)
	}

	/**
	 * Imports a public key from a JsonWebKey (JWK).
	 */
	static async importPublicKey(
		jwk: JsonWebKey,
		algorithm?: string | RsaHashedImportParams | EcKeyImportParams
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		let importAlgorithm: any = algorithm
		let usages: KeyUsage[]

		const isEC = jwk.kty === 'EC' || (typeof algorithm === 'object' && algorithm?.name === 'ECDH') || algorithm === 'ECDH'

		if (isEC) {
			usages = [] // Web Crypto mandates empty key_ops for ECDH public keys
			if (!importAlgorithm || importAlgorithm === 'ECDH') {
				importAlgorithm = { name: 'ECDH', namedCurve: (jwk.crv || 'P-256') as string }
			}
		} else {
			usages = ['encrypt', 'wrapKey']
			if (!importAlgorithm || importAlgorithm === 'RSA-OAEP') {
				if (jwk.kty === 'RSA') {
					const hash = jwk.alg === 'RSA-OAEP-512' ? 'SHA-512' : 'SHA-256'
					importAlgorithm = { name: 'RSA-OAEP', hash }
				} else {
					throw new Error(`[CKeyManager] Unsupported JWK kty: ${jwk.kty}`)
				}
			}
		}

		return await subtle.importKey('jwk', jwk, importAlgorithm, true, usages)
	}


	/**
	 * Imports a private key from a JsonWebKey (JWK).
	 */
	static async importPrivateKey(
		jwk: JsonWebKey,
		algorithm?: string | RsaHashedImportParams | EcKeyImportParams
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		let importAlgorithm: any = algorithm
		let usages: KeyUsage[]

		const isEC = jwk.kty === 'EC' || (typeof algorithm === 'object' && algorithm?.name === 'ECDH') || algorithm === 'ECDH'

		if (isEC) {
			usages = ['deriveKey', 'deriveBits']
			if (!importAlgorithm || importAlgorithm === 'ECDH') {
				importAlgorithm = { name: 'ECDH', namedCurve: (jwk.crv || 'P-256') as string }
			}
		} else {
			usages = ['decrypt', 'unwrapKey']
			if (!importAlgorithm || importAlgorithm === 'RSA-OAEP') {
				if (jwk.kty === 'RSA') {
					const hash = jwk.alg === 'RSA-OAEP-512' ? 'SHA-512' : 'SHA-256'
					importAlgorithm = { name: 'RSA-OAEP', hash }
				} else {
					throw new Error(`[CKeyManager] Unsupported JWK kty: ${jwk.kty}`)
				}
			}
		}

		return await subtle.importKey('jwk', jwk, importAlgorithm, true, usages)
	}

	/**
	 * Imports a public key from a PEM (SPKI) or base64 SPKI string.
	 */
	static async importPublicKeyFromPEM(
		pem: string,
		algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP',
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		hash: 'SHA-256' | 'SHA-512' = 'SHA-256'
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		const cleaned = pem
			.replace(/-----BEGIN[ A-Z0-9_-]+-----/g, '')
			.replace(/-----END[ A-Z0-9_-]+-----/g, '')
			.replace(/\s+/g, '')
		const spkiBytes = CKeyManager.fromBase64(cleaned)

		let importAlgorithm: any
		let usages: KeyUsage[]

		if (algorithm === 'ECDH') {
			importAlgorithm = { name: 'ECDH', namedCurve: curve }
			usages = []
		} else if (algorithm === 'ECDSA') {
			importAlgorithm = { name: 'ECDSA', namedCurve: curve }
			usages = ['verify']
		} else {
			importAlgorithm = { name: 'RSA-OAEP', hash }
			usages = ['encrypt', 'wrapKey']
		}

		try {
			return await subtle.importKey('spki', spkiBytes as BufferSource, importAlgorithm, true, usages)
		} finally {
			spkiBytes.fill(0)
		}
	}

	/**
	 * Imports an ECDSA public key from PEM (SPKI) or base64 SPKI string for signature verification.
	 */
	static async importECDSAPublicKeyFromPEM(
		pem: string,
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'
	): Promise<CryptoKey> {
		return CKeyManager.importPublicKeyFromPEM(pem, 'ECDSA', curve)
	}

	/**
	 * Imports a private key from a PEM (PKCS#8) or base64 PKCS#8 string.
	 */
	static async importPrivateKeyFromPEM(
		pem: string,
		algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP',
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		hash: 'SHA-256' | 'SHA-512' = 'SHA-256'
	): Promise<CryptoKey> {
		if (/BEGIN\s+(RSA|EC)\s+PRIVATE\s+KEY/i.test(pem)) {
			throw new Error(
				`[CKeyManager] Failed to import private key. The provided PEM appears to be in PKCS#1 or SEC1 format. ` +
				`Web Crypto requires PKCS#8 format. Convert your key using: ` +
				`openssl pkcs8 -topk8 -nocrypt -in private.pem -out private_pkcs8.pem.`
			)
		}

		const subtle = getSubtleCrypto()
		const cleaned = pem
			.replace(/-----BEGIN[ A-Z0-9_-]+-----/g, '')
			.replace(/-----END[ A-Z0-9_-]+-----/g, '')
			.replace(/\s+/g, '')
		const pkcs8Bytes = CKeyManager.fromBase64(cleaned)

		let importAlgorithm: any
		let usages: KeyUsage[]

		if (algorithm === 'ECDH') {
			importAlgorithm = { name: 'ECDH', namedCurve: curve }
			usages = ['deriveKey', 'deriveBits']
		} else if (algorithm === 'ECDSA') {
			importAlgorithm = { name: 'ECDSA', namedCurve: curve }
			usages = ['sign']
		} else {
			importAlgorithm = { name: 'RSA-OAEP', hash }
			usages = ['decrypt', 'unwrapKey']
		}

		try {
			return await subtle.importKey('pkcs8', pkcs8Bytes as BufferSource, importAlgorithm, true, usages)
		} finally {
			pkcs8Bytes.fill(0)
		}
	}

	/**
	 * Imports an ECDSA private key from PEM (PKCS#8) or base64 PKCS#8 string for signing.
	 */
	static async importECDSAPrivateKeyFromPEM(
		pem: string,
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'
	): Promise<CryptoKey> {
		return CKeyManager.importPrivateKeyFromPEM(pem, 'ECDSA', curve)
	}

	/**
	 * Exports a public CryptoKey to a standard PEM (SPKI) string.
	 */
	static async exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
		const subtle = getSubtleCrypto()
		const spki = await subtle.exportKey('spki', key)
		let b64: string
		try {
			b64 = CKeyManager.toBase64(spki)
		} finally {
			new Uint8Array(spki).fill(0)
		}
		const lines = b64.match(/.{1,64}/g) || [b64]
		return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----`
	}

	/**
	 * Exports a private CryptoKey to a standard PEM (PKCS#8) string.
	 */
	static async exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
		const subtle = getSubtleCrypto()
		const pkcs8 = await subtle.exportKey('pkcs8', key)
		let b64: string
		try {
			b64 = CKeyManager.toBase64(pkcs8)
		} finally {
			new Uint8Array(pkcs8).fill(0)
		}
		const lines = b64.match(/.{1,64}/g) || [b64]
		return `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----`
	}


	// ── Key Wrapping & Unwrapping ────────────────────────────────────────────

	/**
	 * Wraps a target CryptoKey (e.g. an Account Symmetric Key) using a wrapping key
	 * (AES-KW or RSA-OAEP).
	 */
	static async wrapKey(keyToWrap: CryptoKey, wrappingKey: CryptoKey, format: KeyFormat = 'raw'): Promise<string> {
		const subtle = getSubtleCrypto()
		let wrapAlgorithm: any

		if (wrappingKey.algorithm.name === 'RSA-OAEP') {
			wrapAlgorithm = { name: 'RSA-OAEP' }
		} else if (wrappingKey.algorithm.name === 'AES-KW') {
			wrapAlgorithm = 'AES-KW'
		} else if (wrappingKey.algorithm.name === 'AES-GCM') {
			const iv = getRandomValues(new Uint8Array(12))
			wrapAlgorithm = { name: 'AES-GCM', iv }
			const wrappedBuffer = await subtle.wrapKey(format, keyToWrap, wrappingKey, wrapAlgorithm)
			const combined = new Uint8Array(iv.length + wrappedBuffer.byteLength)
			combined.set(iv, 0)
			combined.set(new Uint8Array(wrappedBuffer), iv.length)
			return CKeyManager.toBase64(combined)
		} else {
			// Fallback to AES-KW format
			wrapAlgorithm = 'AES-KW'
		}

		const wrappedBuffer = await subtle.wrapKey(format, keyToWrap, wrappingKey, wrapAlgorithm)
		return CKeyManager.toBase64(wrappedBuffer)
	}

	/**
	 * Unwraps a base64-encoded wrapped key using an unwrapping key (AES-KW, AES-GCM, or RSA-OAEP).
	 */
	static async unwrapKey(
		wrappedBase64: string,
		unwrappingKey: CryptoKey,
		unwrappedKeyAlgorithm: any = { name: 'AES-GCM', length: 256 },
		extractable: boolean = true,
		keyUsages: KeyUsage[] = ['encrypt', 'decrypt'],
		format: KeyFormat = 'raw'
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		const wrappedBytes = CKeyManager.fromBase64(wrappedBase64)

		let unwrapAlgorithm: any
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
	static async generateAccountDataKey(length: 128 | 192 | 256 = 256, extractable: boolean = false): Promise<CryptoKey> {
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
	static async wrapAccountKeyForUser(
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
				return CKeyManager.toBase64(wrappedBuffer)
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
	static async unwrapAccountKeyForUser(
		wrappedKeyBase64: string,
		userPrivateKey: CryptoKey,
		unwrappedKeyAlgorithm: any = { name: 'AES-GCM', length: 256 },
		extractable: boolean = false
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		if (userPrivateKey.algorithm.name === 'RSA-OAEP') {
			const wrappedBytes = CKeyManager.fromBase64(wrappedKeyBase64)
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
	static async wrapHMACKeyForUser(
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
				return CKeyManager.toBase64(wrappedBuffer)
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
	static async unwrapHMACKeyForUser(
		wrappedKeyBase64: string,
		userPrivateKey: CryptoKey,
		hash: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256',
		extractable: boolean = false
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		if (userPrivateKey.algorithm.name === 'RSA-OAEP') {
			const wrappedBytes = CKeyManager.fromBase64(wrappedKeyBase64)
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
	static async rewrapAccountKeyForUser(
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

		const wrappedBytes = CKeyManager.fromBase64(wrappedKeyBase64)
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

			return CKeyManager.toBase64(rewrappedBuffer)
		} finally {
			// 3. Guarantee memory zeroization of raw intermediate key material
			wrappedBytes.fill(0)
			if (rawKeyBuffer) {
				new Uint8Array(rawKeyBuffer).fill(0)
			}
		}
	}

	// ── Key Derivation Functions (PBKDF2 & HKDF) ──────────────────────────────

	/**
	 * Derives a symmetric AES-GCM CryptoKey from a passphrase using PBKDF2 or HKDF.
	 * Returns the derived CryptoKey and the base64-encoded salt.
	 */
	static async deriveKey(
		passphrase: string | Uint8Array | ArrayBuffer,
		options: IKDFOptions
	): Promise<{ key: CryptoKey; salt: string }> {
		if (
			!passphrase ||
			(typeof passphrase === 'string' && passphrase.trim().length === 0) ||
			(typeof passphrase === 'object' && 'byteLength' in passphrase && (passphrase as any).byteLength === 0)
		) {
			throw new Error('[CKeyManager] Passphrase cannot be empty or undefined for key derivation.')
		}

		const subtle = getSubtleCrypto()

		// Resolve salt (Uint8Array) deterministically
		const saltBytes = CKeyManager.resolveSalt(options.salt)

		const keyLength = options.keyLength || 256
		const hash = options.hash || 'SHA-256'
		const extractable = options.extractable === true

		const rawKeyBytes = typeof passphrase === 'string'
			? textEncoder.encode(passphrase)
			: (passphrase instanceof Uint8Array ? passphrase : new Uint8Array(passphrase))

		try {
			if (options.kdf === 'pbkdf2') {
				const baseKey = await subtle.importKey(
					'raw',
					rawKeyBytes as BufferSource,
					'PBKDF2',
					false,
					['deriveKey']
				)

				const derivedKey = await subtle.deriveKey(
					{
						name: 'PBKDF2',
						salt: saltBytes as BufferSource,
						iterations: options.iterations || 310_000,
						hash
					},
					baseKey,
					{ name: 'AES-GCM', length: keyLength },
					extractable,
					['encrypt', 'decrypt']
				)

				return {
					key: derivedKey,
					salt: CKeyManager.toBase64(saltBytes)
				}
			}

			if (options.kdf === 'hkdf') {
				const baseKey = await subtle.importKey(
					'raw',
					rawKeyBytes as BufferSource,
					'HKDF',
					false,
					['deriveKey']
				)

				const infoBytes = resolveInfoBytes(options.info, 'katlux-derived-aes-key')

				const derivedKey = await subtle.deriveKey(
					{
						name: 'HKDF',
						salt: saltBytes as BufferSource,
						info: infoBytes as BufferSource,
						hash
					},
					baseKey,
					{ name: 'AES-GCM', length: keyLength },
					extractable,
					['encrypt', 'decrypt']
				)

				return {
					key: derivedKey,
					salt: CKeyManager.toBase64(saltBytes)
				}
			}

			throw new Error(`[CKeyManager] Unsupported KDF strategy: ${(options as any).kdf}`)
		} finally {
			if (typeof passphrase === 'string') {
				rawKeyBytes.fill(0)
			}
		}
	}

	/**
	 * Derives an AES-GCM CryptoKey from a high-entropy secret (e.g. an ECDH shared secret key)
	 * using HKDF.
	 */
	static async deriveKeyFromSecret(
		secretKey: CryptoKey,
		options: IHKDFFromSecretOptions = {}
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()

		let saltBytes: Uint8Array
		if (options.salt !== undefined) {
			saltBytes = CKeyManager.resolveSalt(options.salt)
		} else {
			saltBytes = new Uint8Array(16) // Default empty/zero salt per RFC 5869 if not supplied
		}

		const infoBytes = resolveInfoBytes(options.info, 'katlux-ecdh-aes-gcm')
		const hash = options.hash || 'SHA-256'
		const keyLength = options.keyLength || 256
		const extractable = options.extractable === true

		return await subtle.deriveKey(
			{
				name: 'HKDF',
				salt: saltBytes as BufferSource,
				info: infoBytes as BufferSource,
				hash
			},
			secretKey,
			{ name: 'AES-GCM', length: keyLength },
			extractable,
			['encrypt', 'decrypt']
		)
	}

	/**
	 * Derives two domain-separated, cryptographically isolated keys from a user password and salt:
	 * 1. `authKey`: For client authentication, SRP, or server challenge proofs.
	 * 2. `encryptionKey`: For AES-GCM local and field-level data encryption.
	 *
	 * Stage 1 (Password Stretching): PBKDF2-HMAC-SHA256 stretches low-entropy password into master secret.
	 * Stage 2 (Domain Expansion): HKDF-Expand derives subkeys using domain-separated context info tags.
	 * Immediate memory zeroization of intermediate master secret buffer is guaranteed.
	 *
	 * @param password - Master user password or passphrase
	 * @param salt - Salt (or omitted to generate a secure random 16-byte salt)
	 * @param options - PBKDF2 and HKDF configuration options
	 */
	static async deriveAuthAndEncryptionKeys(
		password: string | Uint8Array | ArrayBuffer,
		salt?: Uint8Array | ArrayBuffer | string,
		options: IDeriveAuthAndEncryptionOptions = {}
	): Promise<IDomainDerivedKeys> {
		if (
			!password ||
			(typeof password === 'string' && password.trim().length === 0) ||
			(typeof password === 'object' && 'byteLength' in password && (password as any).byteLength === 0)
		) {
			throw new Error('[CKeyManager] Password cannot be empty or undefined for key derivation.')
		}

		const subtle = getSubtleCrypto()

		// Resolve salt (Uint8Array) deterministically or generate fresh 16-byte random salt
		let saltBytes: Uint8Array
		if (salt !== undefined) {
			saltBytes = CKeyManager.resolveSalt(salt)
		} else {
			saltBytes = CKeyManager.randomBytes(16)
		}
		const saltBase64 = CKeyManager.toBase64(saltBytes)

		const iterations = options.iterations || 310_000
		const hash = options.hash || 'SHA-256'
		const authKeyLength = options.authKeyLength || 256
		const encryptionKeyLength = options.encryptionKeyLength || 256
		const authAlgorithm = options.authAlgorithm || 'HMAC'
		const authInfo = resolveInfoBytes(options.authInfo, 'katlux-auth-key-v1')
		const encryptionInfo = resolveInfoBytes(options.encryptionInfo, 'katlux-encryption-key-v1')
		const extractable = options.extractable === true

		const rawPasswordBytes = typeof password === 'string'
			? textEncoder.encode(password)
			: (password instanceof Uint8Array ? new Uint8Array(password.buffer, password.byteOffset, password.byteLength) : new Uint8Array(password))

		let masterBits: ArrayBuffer | undefined

		try {
			// Stage 1 (Password Stretching): PBKDF2 stretches password + salt into high-entropy master secret
			const baseKey = await subtle.importKey(
				'raw',
				rawPasswordBytes as BufferSource,
				'PBKDF2',
				false,
				['deriveBits']
			)

			const bitsLength = hash === 'SHA-512' ? 512 : 256
			masterBits = await subtle.deriveBits(
				{
					name: 'PBKDF2',
					salt: saltBytes as BufferSource,
					iterations,
					hash
				},
				baseKey,
				bitsLength
			)

			// Stage 2 (Domain Expansion): Import master secret into HKDF and derive isolated subkeys
			const hkdfKey = await subtle.importKey(
				'raw',
				masterBits as BufferSource,
				'HKDF',
				false,
				['deriveKey']
			)

			// 2a. Derive authKey (HMAC or AES-GCM)
			const authDerivedAlgorithm = authAlgorithm === 'AES-GCM'
				? { name: 'AES-GCM', length: authKeyLength }
				: { name: 'HMAC', hash: { name: hash }, length: authKeyLength }
			const authUsages: KeyUsage[] = authAlgorithm === 'AES-GCM'
				? ['encrypt', 'decrypt']
				: ['sign', 'verify']

			const authKey = await subtle.deriveKey(
				{
					name: 'HKDF',
					hash,
					salt: new Uint8Array(0),
					info: authInfo as BufferSource
				},
				hkdfKey,
				authDerivedAlgorithm,
				extractable,
				authUsages
			)

			// 2b. Derive encryptionKey (AES-GCM)
			const encryptionKey = await subtle.deriveKey(
				{
					name: 'HKDF',
					hash,
					salt: new Uint8Array(0),
					info: encryptionInfo as BufferSource
				},
				hkdfKey,
				{ name: 'AES-GCM', length: encryptionKeyLength },
				extractable,
				['encrypt', 'decrypt']
			)

			return {
				authKey,
				encryptionKey,
				salt: saltBase64
			}
		} finally {
			if (typeof password === 'string') {
				rawPasswordBytes.fill(0)
			}
			if (masterBits) {
				new Uint8Array(masterBits).fill(0)
			}
		}
	}

	// ── Digital Signatures, Fingerprints & Access Grants ─────────────────────


	/**
	 * Generates an ECDSA P-256 signing key pair.
	 */
	static async generateSigningKeyPair(
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		extractable: boolean = true
	): Promise<IKeyPair> {
		const subtle = getSubtleCrypto()
		const pair = (await subtle.generateKey(
			{
				name: 'ECDSA',
				namedCurve: curve
			},
			extractable,
			['sign', 'verify']
		)) as CryptoKeyPair

		return {
			publicKey: pair.publicKey,
			privateKey: pair.privateKey
		}
	}

	/**
	 * Generates an ECDSA signing key pair. Alias for generateSigningKeyPair.
	 */
	static async generateECDSAKeyPair(
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		extractable: boolean = true
	): Promise<IKeyPair> {
		return CKeyManager.generateSigningKeyPair(curve, extractable)
	}

	/**
	 * Generates a deterministic SHA-256 fingerprint for a public key (SPKI or raw).
	 * Formatted as `SHA256:<base64url>`.
	 */
	static async getKeyFingerprint(
		publicKey: CryptoKey | Uint8Array | ArrayBuffer | string
	): Promise<string> {
		const subtle = getSubtleCrypto()
		let rawBytes: Uint8Array | ArrayBuffer

		if (typeof publicKey === 'object' && publicKey !== null && 'algorithm' in publicKey) {
			const cryptoKey = publicKey as CryptoKey
			rawBytes = await subtle.exportKey('spki', cryptoKey)
		} else if (publicKey instanceof Uint8Array) {
			rawBytes = publicKey
		} else if (publicKey instanceof ArrayBuffer) {
			rawBytes = publicKey
		} else if (typeof publicKey === 'string') {
			const trimmed = publicKey.trim()
			if (trimmed.startsWith('-----BEGIN')) {
				// PEM format: strip headers and whitespace
				const b64 = trimmed.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
				rawBytes = CKeyManager.fromBase64(b64)
			} else {
				// Base64 or plain string
				try {
					rawBytes = CKeyManager.fromBase64(trimmed)
				} catch {
					rawBytes = textEncoder.encode(trimmed)
				}
			}
		} else {
			throw new Error(
				'[CKeyManager] Invalid key input for getKeyFingerprint: expected CryptoKey, Uint8Array, ArrayBuffer, or string.'
			)
		}

		const hashBuffer = await subtle.digest('SHA-256', rawBytes as BufferSource)
		const b64 = CKeyManager.toBase64(hashBuffer)
		const b64url = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
		return `SHA256:${b64url}`
	}

	/**
	 * Signs arbitrary data or JSON objects using an ECDSA P-256 private key.
	 * Objects are automatically serialized via canonicalizeJson() before hashing.
	 */
	static async sign(
		data: any | string | Uint8Array,
		privateKey: CryptoKey
	): Promise<string> {
		const subtle = getSubtleCrypto()

		if (!privateKey || !privateKey.algorithm || privateKey.algorithm.name !== 'ECDSA') {
			throw new Error('[CKeyManager] sign requires an ECDSA private key.')
		}

		let dataBytes: Uint8Array
		if (data instanceof Uint8Array) {
			dataBytes = data
		} else if (ArrayBuffer.isView(data)) {
			dataBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
		} else if (data instanceof ArrayBuffer) {
			dataBytes = new Uint8Array(data)
		} else if (typeof data === 'string') {
			dataBytes = textEncoder.encode(data)
		} else {
			const canonical = canonicalizeJson(data)
			dataBytes = textEncoder.encode(canonical)
		}

		const namedCurve = (privateKey.algorithm as any).namedCurve || 'P-256'
		const hashName = namedCurve === 'P-384' ? 'SHA-384' : namedCurve === 'P-521' ? 'SHA-512' : 'SHA-256'

		const signatureBuffer = await subtle.sign(
			{
				name: 'ECDSA',
				hash: { name: hashName }
			},
			privateKey,
			dataBytes as BufferSource
		)

		return CKeyManager.toBase64(signatureBuffer)
	}

	/**
	 * Verifies an ECDSA P-256 signature against original data or JSON object.
	 */
	static async verify(
		data: any | string | Uint8Array,
		signature: string,
		publicKey: CryptoKey
	): Promise<boolean> {
		const subtle = getSubtleCrypto()

		if (!publicKey || !publicKey.algorithm || publicKey.algorithm.name !== 'ECDSA') {
			throw new Error('[CKeyManager] verify requires an ECDSA public key.')
		}
		if (typeof signature !== 'string' || !signature.trim()) {
			return false
		}

		try {
			const signatureBytes = CKeyManager.fromBase64(signature)

			let dataBytes: Uint8Array
			if (data instanceof Uint8Array) {
				dataBytes = data
			} else if (ArrayBuffer.isView(data)) {
				dataBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
			} else if (data instanceof ArrayBuffer) {
				dataBytes = new Uint8Array(data)
			} else if (typeof data === 'string') {
				dataBytes = textEncoder.encode(data)
			} else {
				const canonical = canonicalizeJson(data)
				dataBytes = textEncoder.encode(canonical)
			}

			const namedCurve = (publicKey.algorithm as any).namedCurve || 'P-256'
			const hashName = namedCurve === 'P-384' ? 'SHA-384' : namedCurve === 'P-521' ? 'SHA-512' : 'SHA-256'

			return await subtle.verify(
				{
					name: 'ECDSA',
					hash: { name: hashName }
				},
				publicKey,
				signatureBytes as BufferSource,
				dataBytes as BufferSource
			)
		} catch {
			return false
		}
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for an arbitrary term using the supplied CryptoKey.
	 * Performs Unicode NFKC normalization, trimming, and lowercasing before computing the signature.
	 *
	 * @param value - The input string, number, or object to compute the blind index for.
	 * @param hmacKey - CryptoKey configured for HMAC signing.
	 * @returns Lowercase hexadecimal HMAC-SHA256 blind index hash.
	 */
	static async computeBlindIndex(value: any, hmacKey: CryptoKey): Promise<string> {
		if (value === null || value === undefined) return ''
		const normalized = String(value).normalize('NFKC').trim().toLowerCase()
		if (!normalized) return ''
		if (!hmacKey || !hmacKey.algorithm || hmacKey.algorithm.name !== 'HMAC') {
			throw new Error('[CKeyManager] computeBlindIndex requires an HMAC CryptoKey.')
		}
		const subtle = getSubtleCrypto()
		const signature = await subtle.sign('HMAC', hmacKey, textEncoder.encode(normalized) as BufferSource)
		return Array.from(new Uint8Array(signature)).map(b => b.toString(16).padStart(2, '0')).join('')
	}

	/**
	 * Signs a structured access grant, embedding signature and granter key fingerprint.
	 */
	static async signGrant(
		grant: IAccessGrant,
		granterPrivateKey: CryptoKey,
		granterPublicKey?: CryptoKey
	): Promise<ISignedGrant> {
		if (!grant || typeof grant !== 'object') {
			throw new Error('[CKeyManager] signGrant requires a valid grant object.')
		}

		let fingerprint: string
		if (granterPublicKey) {
			fingerprint = await CKeyManager.getKeyFingerprint(granterPublicKey)
		} else {
			// Attempt to derive fingerprint from extractable private key
			const subtle = getSubtleCrypto()
			try {
				const jwk = await subtle.exportKey('jwk', granterPrivateKey)
				const pubJwk: JsonWebKey = {
					kty: jwk.kty,
					crv: jwk.crv,
					x: jwk.x,
					y: jwk.y,
					ext: true,
					key_ops: ['verify']
				}
				const pubKey = await subtle.importKey(
					'jwk',
					pubJwk,
					{ name: 'ECDSA', namedCurve: jwk.crv || 'P-256' },
					true,
					['verify']
				)
				fingerprint = await CKeyManager.getKeyFingerprint(pubKey)
			} catch {
				throw new Error(
					'[CKeyManager] signGrant requires granterPublicKey when granterPrivateKey is non-extractable.'
				)
			}
		}

		const signature = await CKeyManager.sign(grant, granterPrivateKey)

		return {
			grant: { ...grant },
			signature,
			fingerprint
		}
	}

	/**
	 * Verifies the authenticity and integrity of a signed access grant against granter public key.
	 */
	static async verifyGrant(
		signedGrant: ISignedGrant,
		granterPublicKey: CryptoKey,
		options?: IVerifyGrantOptions
	): Promise<boolean> {
		if (
			!signedGrant ||
			!signedGrant.grant ||
			!signedGrant.signature ||
			!signedGrant.fingerprint ||
			!granterPublicKey
		) {
			return false
		}

		// 1. Verify key fingerprint matches granterPublicKey (prevents key-substitution attack)
		const expectedFingerprint = await CKeyManager.getKeyFingerprint(granterPublicKey)
		if (signedGrant.fingerprint !== expectedFingerprint) {
			return false
		}

		// 2. Check expiration if opted in
		if (options?.checkExpiry && signedGrant.grant.expiresAt !== undefined) {
			const now = options.now ?? Date.now()
			if (now > signedGrant.grant.expiresAt) {
				return false
			}
		}

		// 3. Verify digital signature against canonical grant data
		return await CKeyManager.verify(signedGrant.grant, signedGrant.signature, granterPublicKey)
	}
}

