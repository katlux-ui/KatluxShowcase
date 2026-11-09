import type {
	IKeyPair,
	IKDFOptions,
	IHKDFFromSecretOptions,
	IAccessGrant,
	ISignedGrant,
	IVerifyGrantOptions,
	IDomainDerivedKeys,
	IDeriveAuthAndEncryptionOptions,
	IEncryptedPayload,
	IRekeyPayloadOptions,
	IRekeyKeypairParams,
	IRekeyedKeypairResult,
	IKeyPin,
	IKeyPinningStore,
	IKeyResetAttestation,
	ISignedKeyResetAttestation,
	IKeyPinChangeEvent,
	TTrustedAuthorities,
	IVerifyAndPinOptions,
	IVerifyAndPinResult,
	IBlindIndexKeyring,
	IBlindIndexOptions,
	TBlindIndexKeyStatus,
	TKeyProvider
} from './types'
import { getSubtleCrypto, getRandomValues, resolveInfoBytes, textEncoder, toBase64, canonicalizeJson } from './cryptoUtils'
import { normalizeFilterValue, type INormalizeOptions } from '../utils/normalization'

/**
 * Static cryptographic key lifecycle management utility.
 * Provides key generation, JWK import/export, key wrapping (AES-KW / RSA-OAEP),
 * and standard Key Derivation Functions (PBKDF2 / HKDF).
 */
export class CKeyManager {
	private static _bidxHmacKeyCache = new Map<string, CryptoKey>()

	/**
	 * Clears the in-memory memoization cache for derived blind-index HMAC CryptoKeys.
	 */
	static clearBlindIndexKeyCache(): void {
		CKeyManager._bidxHmacKeyCache.clear()
	}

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
		algorithm?: string | RsaHashedImportParams | EcKeyImportParams,
		extractable: boolean = false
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

		return await subtle.importKey('jwk', jwk, importAlgorithm, extractable, usages)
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
		hash: 'SHA-256' | 'SHA-512' = 'SHA-256',
		extractable: boolean = false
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
			return await subtle.importKey('pkcs8', pkcs8Bytes as BufferSource, importAlgorithm, extractable, usages)
		} finally {
			pkcs8Bytes.fill(0)
		}
	}

	/**
	 * Imports an ECDSA private key from PEM (PKCS#8) or base64 PKCS#8 string for signing.
	 */
	static async importECDSAPrivateKeyFromPEM(
		pem: string,
		curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
		extractable: boolean = false
	): Promise<CryptoKey> {
		return CKeyManager.importPrivateKeyFromPEM(pem, 'ECDSA', curve, 'SHA-256', extractable)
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
		extractable: boolean = false,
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
		const authExtractable = options.extractable === true
		const encryptionExtractable = options.encryptionKeyExtractable !== undefined
			? options.encryptionKeyExtractable === true
			: authExtractable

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
				authExtractable,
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
				encryptionExtractable,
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
	 * Derives or validates an HMAC-SHA256 CryptoKey for deterministic blind indexing.
	 *
	 * Security Guarantees:
	 * 1. Dedicated Key Requirement: Throws ERR_BIDX_MISSING_HMAC_KEY if keyMaterial is missing/undefined.
	 * 2. Domain Separation: If a string passphrase is provided, it is NEVER imported directly as raw HMAC key material.
	 *    Instead, it is derived using HKDF with an independent salt ('katlux-blind-index-salt-v1') and explicit
	 *    domain separation info ('katlux-blind-index'). This prevents GPU dictionary attacks against the AES data key.
	 * 3. Type Enforcement: If a CryptoKey is passed, enforces algorithm.name === 'HMAC'.
	 */
	static async deriveBlindIndexHmacKey(keyMaterial: TKeyProvider | CryptoKey | undefined): Promise<CryptoKey> {
		if (!keyMaterial) {
			throw new Error('[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind indexing requires a dedicated HMAC key.')
		}

		let resolvedKey: any = typeof keyMaterial === 'function'
			? await (keyMaterial as Function)()
			: keyMaterial

		if (!resolvedKey) {
			throw new Error('[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind indexing requires a dedicated HMAC key.')
		}

		if (typeof resolvedKey !== 'string' && (resolvedKey as CryptoKey).algorithm) {
			const cryptoKey = resolvedKey as CryptoKey
			if (cryptoKey.algorithm && cryptoKey.algorithm.name === 'HMAC') {
				return cryptoKey
			}
			throw new Error(`[CKeyManager] ERR_BIDX_INVALID_KEY_TYPE: Expected an HMAC CryptoKey, got '${cryptoKey.algorithm?.name || 'unknown'}'.`)
		}

		const subtle = getSubtleCrypto()

		if (typeof resolvedKey === 'string') {
			if (resolvedKey.trim().length === 0) {
				throw new Error('[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind index HMAC key passphrase cannot be empty.')
			}

			const cachedKey = CKeyManager._bidxHmacKeyCache.get(resolvedKey)
			if (cachedKey) {
				return cachedKey
			}

			// Stage 1: PBKDF2 stretching (310,000 iterations per OWASP recommendation)
			const baseKey = await subtle.importKey(
				'raw',
				textEncoder.encode(resolvedKey) as BufferSource,
				'PBKDF2',
				false,
				['deriveBits']
			)

			const masterBits = await subtle.deriveBits(
				{
					name: 'PBKDF2',
					salt: textEncoder.encode('katlux-blind-index-salt-v1') as BufferSource,
					iterations: 310_000,
					hash: 'SHA-256'
				},
				baseKey,
				256
			)

			// Stage 2: HKDF expansion with domain separation 'katlux-blind-index'
			const hkdfKey = await subtle.importKey(
				'raw',
				masterBits,
				'HKDF',
				false,
				['deriveKey']
			)

			const derivedHmacKey = await subtle.deriveKey(
				{
					name: 'HKDF',
					hash: 'SHA-256',
					salt: textEncoder.encode('katlux-blind-index-salt-v1') as BufferSource,
					info: textEncoder.encode('katlux-blind-index') as BufferSource
				},
				hkdfKey,
				{ name: 'HMAC', hash: 'SHA-256', length: 256 },
				false,
				['sign']
			)

			// Immediate zeroization of intermediate masterBits
			new Uint8Array(masterBits).fill(0)

			CKeyManager._bidxHmacKeyCache.set(resolvedKey, derivedHmacKey)
			return derivedHmacKey
		}

		const rawBytes = resolvedKey instanceof Uint8Array
			? resolvedKey
			: new Uint8Array(resolvedKey as any)

		if (rawBytes.byteLength === 0) {
			throw new Error('[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind index HMAC key material cannot be empty.')
		}

		return await subtle.importKey(
			'raw',
			rawBytes as BufferSource,
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		)
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for an arbitrary term using the supplied CryptoKey.
	 * Performs Unicode NFKC normalization, trimming, and lowercasing before computing the signature.
	 *
	 * Enforces cryptographic domain separation:
	 * `token = HMAC("${kid ? kid + ':' : ''}${fieldName}:${tokenType}:${normalizedValue}", key)`
	 *
	 * @param value - The input string, number, or object to compute the blind index for.
	 * @param hmacKey - CryptoKey configured for HMAC signing.
	 * @param options - Normalization options and optional domain separation context ({ field?: string; type?: 'eq' | 'tri'; kid?: string }).
	 * @returns Lowercase hexadecimal HMAC-SHA256 blind index hash.
	 */
	static async computeBlindIndex(
		value: any,
		hmacKey: CryptoKey,
		options?: IBlindIndexOptions
	): Promise<string> {
		if (value === null || value === undefined) return ''
		const normalized = normalizeFilterValue(value, options)
		if (!normalized) return ''
		if (!hmacKey || !hmacKey.algorithm || hmacKey.algorithm.name !== 'HMAC') {
			throw new Error('[CKeyManager] computeBlindIndex requires an HMAC CryptoKey.')
		}

		const fieldPart = options?.field ?? ''
		const typePart = options?.type ?? 'eq'
		const kidPart = options?.kid ? `${options.kid}:` : ''
		const inputToSign = `${kidPart}${fieldPart}:${typePart}:${normalized}`

		const subtle = getSubtleCrypto()
		const signature = await subtle.sign('HMAC', hmacKey, textEncoder.encode(inputToSign) as BufferSource)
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

	// ── Passphrase Re-Keying & Asymmetric Keypair Lifecycle ─────────────────

	/**
	 * Encrypts raw bytes (e.g. PKCS#8 private key) into a standardized Katlux AES-GCM envelope.
	 *
	 * @param data - Raw byte buffer or Uint8Array to encrypt
	 * @param key - AES-GCM CryptoKey (KEK)
	 * @param options - Optional AAD, IV, or Key Identifier (kid)
	 */
	static async encryptPayload(
		data: ArrayBuffer | Uint8Array,
		key: CryptoKey,
		options?: { iv?: Uint8Array; aad?: string | Uint8Array | ArrayBuffer; kid?: string }
	): Promise<IEncryptedPayload> {
		if (!data || (data instanceof Uint8Array && data.byteLength === 0) || (data instanceof ArrayBuffer && data.byteLength === 0)) {
			throw new Error('[CKeyManager] encryptPayload requires non-empty data buffer.')
		}
		if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM') {
			throw new Error('[CKeyManager] encryptPayload requires an AES-GCM CryptoKey.')
		}
		const subtle = getSubtleCrypto()
		const iv = options?.iv || CKeyManager.randomBytes(12)
		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		let hasAad = false
		if (options?.aad !== undefined && options?.aad !== null) {
			const aadBytes = typeof options.aad === 'string'
				? textEncoder.encode(options.aad)
				: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
			if (aadBytes.byteLength > 0) {
				encryptParams.additionalData = aadBytes as BufferSource
				hasAad = true
			}
		}

		const dataBytes = data instanceof Uint8Array ? data : new Uint8Array(data)
		const ciphertextBuffer = await subtle.encrypt(encryptParams, key, dataBytes as BufferSource)

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM',
			...(options?.kid ? { kid: options.kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
	}

	/**
	 * Decrypts an AES-GCM encrypted envelope back into raw bytes.
	 *
	 * @param payload - Standardized Katlux AES-GCM envelope
	 * @param key - AES-GCM CryptoKey (KEK)
	 * @param options - Optional AAD
	 * @returns Raw decrypted ArrayBuffer
	 */
	static async decryptPayload(
		payload: IEncryptedPayload,
		key: CryptoKey,
		options?: { aad?: string | Uint8Array | ArrayBuffer }
	): Promise<ArrayBuffer> {
		if (
			!payload ||
			typeof payload !== 'object' ||
			payload.__encrypted !== true ||
			typeof payload.ciphertext !== 'string' ||
			typeof payload.iv !== 'string'
		) {
			throw new Error('[CKeyManager] Invalid payload shape for decryptPayload: expected __encrypted, ciphertext, and iv.')
		}
		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CKeyManager] Unsupported algorithm '${payload.alg}': decryptPayload requires 'AES-GCM'.`)
		}
		if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM') {
			throw new Error('[CKeyManager] decryptPayload requires an AES-GCM CryptoKey.')
		}

		const subtle = getSubtleCrypto()
		const iv = CKeyManager.fromBase64(payload.iv)
		let ciphertextBytes = CKeyManager.fromBase64(payload.ciphertext)
		if (payload.tag) {
			const tagBytes = CKeyManager.fromBase64(payload.tag)
			const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
			combined.set(ciphertextBytes, 0)
			combined.set(tagBytes, ciphertextBytes.length)
			ciphertextBytes.fill(0)
			tagBytes.fill(0)
			ciphertextBytes = combined
		}

		const decryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (options?.aad !== undefined && options?.aad !== null) {
			const aadBytes = typeof options.aad === 'string'
				? textEncoder.encode(options.aad)
				: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
			if (aadBytes.byteLength > 0) {
				decryptParams.additionalData = aadBytes as BufferSource
			}
		}

		try {
			return await subtle.decrypt(decryptParams, key, ciphertextBytes as BufferSource)
		} catch {
			const error = new Error('[CKeyManager] ERR_REKEY_DECRYPT_FAILED: Decryption of encrypted payload failed.')
			;(error as any).code = 'ERR_REKEY_DECRYPT_FAILED'
			throw error
		} finally {
			iv.fill(0)
			ciphertextBytes.fill(0)
		}
	}

	/**
	 * Atomically re-keys an existing AES-GCM encrypted envelope from oldKey to newKey.
	 * Decrypts with oldKey, derives a fresh random 96-bit IV, and re-encrypts with newKey.
	 * Memory zeroization of internal plaintext and ciphertext buffers is guaranteed via try...finally.
	 *
	 * @param payload - Existing AES-GCM encrypted payload envelope
	 * @param oldKey - Current AES-GCM CryptoKey (KEK)
	 * @param newKey - New AES-GCM CryptoKey (KEK)
	 * @param options - Optional AAD, newAad, and newKid overrides
	 */
	static async rekeyEncryptedPayload(
		payload: IEncryptedPayload,
		oldKey: CryptoKey,
		newKey: CryptoKey,
		options?: IRekeyPayloadOptions
	): Promise<IEncryptedPayload> {
		if (
			!payload ||
			typeof payload !== 'object' ||
			payload.__encrypted !== true ||
			typeof payload.ciphertext !== 'string' ||
			typeof payload.iv !== 'string'
		) {
			throw new Error('[CKeyManager] Invalid payload shape for rekeyEncryptedPayload: expected __encrypted, ciphertext, and iv.')
		}
		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CKeyManager] Unsupported algorithm '${payload.alg}': rekeyEncryptedPayload requires 'AES-GCM'.`)
		}
		if (!oldKey || !newKey) {
			throw new Error('[CKeyManager] Both oldKey and newKey CryptoKeys are required for rekeyEncryptedPayload.')
		}

		const subtle = getSubtleCrypto()
		const ivBytes = CKeyManager.fromBase64(payload.iv)
		let ciphertextBytes = CKeyManager.fromBase64(payload.ciphertext)
		if (payload.tag) {
			const tagBytes = CKeyManager.fromBase64(payload.tag)
			const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
			combined.set(ciphertextBytes, 0)
			combined.set(tagBytes, ciphertextBytes.length)
			ciphertextBytes.fill(0)
			tagBytes.fill(0)
			ciphertextBytes = combined
		}

		let decryptedBuffer: ArrayBuffer | undefined
		let decryptedBytes: Uint8Array | undefined

		try {
			// 1. Decrypt using oldKey and original AAD
			const decryptParams: AesGcmParams = {
				name: 'AES-GCM',
				iv: ivBytes as BufferSource
			}
			if (options?.aad !== undefined && options?.aad !== null) {
				const aadBytes = typeof options.aad === 'string'
					? textEncoder.encode(options.aad)
					: (options.aad instanceof Uint8Array ? options.aad : new Uint8Array(options.aad))
				if (aadBytes.byteLength > 0) {
					decryptParams.additionalData = aadBytes as BufferSource
				}
			}

			try {
				decryptedBuffer = await subtle.decrypt(decryptParams, oldKey, ciphertextBytes as BufferSource)
				decryptedBytes = new Uint8Array(decryptedBuffer)
			} catch {
				const err = new Error('[CKeyManager] ERR_REKEY_DECRYPT_FAILED: Decryption of encrypted payload failed.')
				;(err as any).code = 'ERR_REKEY_DECRYPT_FAILED'
				throw err
			}

			// 2. Generate fresh 96-bit IV for re-encryption
			const newIv = CKeyManager.randomBytes(12)
			const encryptParams: AesGcmParams = {
				name: 'AES-GCM',
				iv: newIv as BufferSource
			}
			const effectiveNewAad = options?.newAad !== undefined ? options.newAad : options?.aad
			let hasNewAad = false
			if (effectiveNewAad !== undefined && effectiveNewAad !== null) {
				const newAadBytes = typeof effectiveNewAad === 'string'
					? textEncoder.encode(effectiveNewAad)
					: (effectiveNewAad instanceof Uint8Array ? effectiveNewAad : new Uint8Array(effectiveNewAad))
				if (newAadBytes.byteLength > 0) {
					encryptParams.additionalData = newAadBytes as BufferSource
					hasNewAad = true
				}
			}

			// 3. Re-encrypt with newKey
			const newCiphertextBuffer = await subtle.encrypt(encryptParams, newKey, decryptedBytes as BufferSource)

			const kid = options?.newKid !== undefined ? options.newKid : payload.kid

			return {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(newCiphertextBuffer),
				iv: CKeyManager.toBase64(newIv),
				alg: 'AES-GCM',
				...(kid ? { kid } : {}),
				...(hasNewAad ? { aad: true } : {})
			}
		} finally {
			// Best-effort memory zeroization of allocated buffers
			ivBytes.fill(0)
			ciphertextBytes.fill(0)
			if (decryptedBytes) {
				decryptedBytes.fill(0)
			}
		}
	}

	/**
	 * Zero-knowledge master passphrase re-keying pipeline for user keypairs.
	 *
	 * Persistence Contract:
	 * The caller must persist `encryptedPrivateKey`, `encryptedSigningKey`, `newSalt`, and the server
	 * auth verifier ATOMICALLY (within a single database transaction or API request).
	 * Partial persistence will lock the user out permanently.
	 *
	 * Zeroization Notice:
	 * JavaScript memory zeroization (`fill(0)`) is best-effort due to garbage collector copies,
	 * string immutability, and V8/SpiderMonkey engine internals. It strictly zeroes typed array buffers
	 * allocated within Katlux control.
	 *
	 * Key Extractability:
	 * All derived Key-Encrypting Keys (KEKs) are strictly non-extractable (`extractable: false`).
	 * `authKey` extractability follows `newKdfOptions.extractable` (defaults to false).
	 *
	 * @param params - Re-keying configuration parameters
	 * @returns Rekeyed private key envelopes, new salt, and fresh derived subkeys
	 */
	static async rekeyUserKeypair(params: IRekeyKeypairParams): Promise<IRekeyedKeypairResult> {
		if (!params) {
			throw new Error('[CKeyManager] rekeyUserKeypair requires parameters.')
		}
		if (typeof params.currentPassphrase !== 'string' || !params.currentPassphrase) {
			throw new Error('[CKeyManager] currentPassphrase is required and must be a string.')
		}
		if (typeof params.newPassphrase !== 'string' || !params.newPassphrase) {
			throw new Error('[CKeyManager] newPassphrase is required and must be a string.')
		}
		if (params.newPassphrase === params.currentPassphrase) {
			const err = new Error('[CKeyManager] ERR_REKEY_SAME_PASSPHRASE: New passphrase must be different from current passphrase.')
			;(err as any).code = 'ERR_REKEY_SAME_PASSPHRASE'
			throw err
		}
		if (!params.encryptedPrivateKey || !params.encryptedSigningKey) {
			throw new Error('[CKeyManager] Both encryptedPrivateKey and encryptedSigningKey payloads are required.')
		}
		if (params.currentSalt === undefined || params.currentSalt === null) {
			throw new Error('[CKeyManager] currentSalt is required.')
		}

		// 1. Derive old keys from current passphrase and salt (KEK is non-extractable)
		const oldKeys = await CKeyManager.deriveAuthAndEncryptionKeys(
			params.currentPassphrase,
			params.currentSalt,
			{
				...(params.kdfOptions || {}),
				extractable: false,
				encryptionKeyExtractable: false
			}
		)

		// 2. Validate currentPassphrase BEFORE generating any new salt or keys (failure atomicity)
		let testPrivateKeyBytes: ArrayBuffer | undefined
		let testSigningKeyBytes: ArrayBuffer | undefined
		try {
			testPrivateKeyBytes = await CKeyManager.decryptPayload(params.encryptedPrivateKey, oldKeys.encryptionKey, {
				aad: params.privateKeyAad
			})
			testSigningKeyBytes = await CKeyManager.decryptPayload(params.encryptedSigningKey, oldKeys.encryptionKey, {
				aad: params.signingKeyAad
			})
		} catch {
			const err = new Error('[CKeyManager] ERR_INVALID_CURRENT_PASSPHRASE: Current passphrase failed authentication/decryption.')
			;(err as any).code = 'ERR_INVALID_CURRENT_PASSPHRASE'
			throw err
		} finally {
			if (testPrivateKeyBytes) new Uint8Array(testPrivateKeyBytes).fill(0)
			if (testSigningKeyBytes) new Uint8Array(testSigningKeyBytes).fill(0)
		}

		// 3. Generate a fresh 16-byte random salt for the new passphrase
		const newSaltBytes = CKeyManager.randomBytes(16)
		const newSalt = CKeyManager.toBase64(newSaltBytes)

		// 4. Derive new subkeys (KEK is strictly non-extractable; authKey follows newKdfOptions.extractable)
		const newKdfOpts: IDeriveAuthAndEncryptionOptions = {
			...(params.kdfOptions || {}),
			...(params.newKdfOptions || {}),
			extractable: params.newKdfOptions?.extractable ?? params.kdfOptions?.extractable ?? false,
			encryptionKeyExtractable: false
		}
		const newKeys = await CKeyManager.deriveAuthAndEncryptionKeys(
			params.newPassphrase,
			newSalt,
			newKdfOpts
		)

		// 5. Re-encrypt both private key envelopes
		const rekeyedPrivateKey = await CKeyManager.rekeyEncryptedPayload(
			params.encryptedPrivateKey,
			oldKeys.encryptionKey,
			newKeys.encryptionKey,
			{
				aad: params.privateKeyAad,
				newAad: params.newPrivateKeyAad ?? params.privateKeyAad
			}
		)

		const rekeyedSigningKey = await CKeyManager.rekeyEncryptedPayload(
			params.encryptedSigningKey,
			oldKeys.encryptionKey,
			newKeys.encryptionKey,
			{
				aad: params.signingKeyAad,
				newAad: params.newSigningKeyAad ?? params.signingKeyAad
			}
		)

		// 6. Self-check before returning: decrypt with new KEK and verify public key continuity
		const subtle = getSubtleCrypto()
		let checkRsaBuffer: ArrayBuffer | undefined
		let checkEcdsaBuffer: ArrayBuffer | undefined
		let checkRsaBytes: Uint8Array | undefined
		let checkEcdsaBytes: Uint8Array | undefined

		try {
			const effectivePrivAad = params.newPrivateKeyAad ?? params.privateKeyAad
			const effectiveSignAad = params.newSigningKeyAad ?? params.signingKeyAad

			checkRsaBuffer = await CKeyManager.decryptPayload(rekeyedPrivateKey, newKeys.encryptionKey, {
				aad: effectivePrivAad
			})
			checkRsaBytes = new Uint8Array(checkRsaBuffer)

			checkEcdsaBuffer = await CKeyManager.decryptPayload(rekeyedSigningKey, newKeys.encryptionKey, {
				aad: effectiveSignAad
			})
			checkEcdsaBytes = new Uint8Array(checkEcdsaBuffer)

			if (params.publicKeys) {
				if (params.publicKeys.encryption) {
					const rsaAlgo = params.publicKeys.encryption.algorithm as any
					const hashName = rsaAlgo.hash?.name || (typeof rsaAlgo.hash === 'string' ? rsaAlgo.hash : 'SHA-256')
					let rsaPrivKey: CryptoKey
					try {
						rsaPrivKey = await subtle.importKey(
							'pkcs8',
							checkRsaBytes as BufferSource,
							{ name: 'RSA-OAEP', hash: { name: hashName } },
							false,
							['decrypt']
						)
					} catch (importErr: any) {
						const err = new Error(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Failed to import rekeyed RSA private key: ${importErr.message}`)
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					}

					const probe = CKeyManager.randomBytes(32)
					let decryptedProbeBuffer: ArrayBuffer
					try {
						const cipherProbe = await subtle.encrypt({ name: 'RSA-OAEP' }, params.publicKeys.encryption, probe as BufferSource)
						decryptedProbeBuffer = await subtle.decrypt({ name: 'RSA-OAEP' }, rsaPrivKey, cipherProbe)
					} catch (probeErr: any) {
						const err = new Error(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: RSA encrypt/decrypt round-trip verification failed: ${probeErr.message}`)
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					}

					const decryptedProbeBytes = new Uint8Array(decryptedProbeBuffer)
					let match = decryptedProbeBytes.length === probe.length
					if (match) {
						for (let i = 0; i < probe.length; i++) {
							if (decryptedProbeBytes[i] !== probe[i]) {
								match = false
								break
							}
						}
					}
					probe.fill(0)
					decryptedProbeBytes.fill(0)
					if (!match) {
						const err = new Error('[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: RSA round-trip decrypted probe does not match original.')
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					}
				}

				if (params.publicKeys.signing) {
					const ecdsaAlgo = params.publicKeys.signing.algorithm as any
					const namedCurve = ecdsaAlgo.namedCurve || 'P-256'
					const hashName = namedCurve === 'P-384' ? 'SHA-384' : namedCurve === 'P-521' ? 'SHA-512' : 'SHA-256'
					let ecdsaPrivKey: CryptoKey
					try {
						ecdsaPrivKey = await subtle.importKey(
							'pkcs8',
							checkEcdsaBytes as BufferSource,
							{ name: 'ECDSA', namedCurve },
							false,
							['sign']
						)
					} catch (importErr: any) {
						const err = new Error(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Failed to import rekeyed ECDSA signing key: ${importErr.message}`)
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					}

					const probe = CKeyManager.randomBytes(32)
					let signature: ArrayBuffer
					let valid = false
					try {
						signature = await subtle.sign(
							{ name: 'ECDSA', hash: { name: hashName } },
							ecdsaPrivKey,
							probe as BufferSource
						)
						valid = await subtle.verify(
							{ name: 'ECDSA', hash: { name: hashName } },
							params.publicKeys.signing,
							signature,
							probe as BufferSource
						)
					} catch (signErr: any) {
						const err = new Error(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: ECDSA sign/verify check failed: ${signErr.message}`)
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					} finally {
						probe.fill(0)
					}
					if (!valid) {
						const err = new Error('[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: ECDSA signature did not verify against public signing key.')
						;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
						throw err
					}
				}
			}
		} catch (selfCheckErr: any) {
			if (selfCheckErr.code === 'ERR_REKEY_KEYPAIR_MISMATCH') {
				throw selfCheckErr
			}
			const err = new Error(`[CKeyManager] ERR_REKEY_KEYPAIR_MISMATCH: Self-check verification failed: ${selfCheckErr.message}`)
			;(err as any).code = 'ERR_REKEY_KEYPAIR_MISMATCH'
			throw err
		} finally {
			if (checkRsaBytes) checkRsaBytes.fill(0)
			if (checkEcdsaBytes) checkEcdsaBytes.fill(0)
		}

		return {
			encryptedPrivateKey: rekeyedPrivateKey,
			encryptedSigningKey: rekeyedSigningKey,
			newSalt,
			newKeys
		}
	}

	// ── Cryptographic Key Pinning (TOFU) & Reset Attestation Protocol ──────

	/**
	 * Helper to resolve a CryptoKey from a TTrustedAuthorities structure matching a given authorityFingerprint.
	 */
	private static async resolveAuthorityCryptoKey(
		trustedAuthorities: TTrustedAuthorities,
		authorityFingerprint: string
	): Promise<CryptoKey | null> {
		if (!trustedAuthorities || !authorityFingerprint) return null

		// Map lookup
		if (trustedAuthorities instanceof Map) {
			if (trustedAuthorities.has(authorityFingerprint)) {
				const val = trustedAuthorities.get(authorityFingerprint)
				if (val && typeof val === 'object') return val
			}
			for (const [keyFp, key] of trustedAuthorities.entries()) {
				if (keyFp === authorityFingerprint && key) return key
				if (key && typeof key === 'object') {
					try {
						const fp = await CKeyManager.getKeyFingerprint(key)
						if (fp === authorityFingerprint) return key
					} catch {
						// ignore
					}
				}
			}
			return null
		}

		// Array lookup
		if (Array.isArray(trustedAuthorities)) {
			for (const item of trustedAuthorities) {
				if (!item) continue
				if (typeof item === 'object' && 'key' in item && (item as any).key) {
					if ((item as any).fingerprint === authorityFingerprint) {
						return (item as any).key
					}
					try {
						const fp = await CKeyManager.getKeyFingerprint((item as any).key)
						if (fp === authorityFingerprint) return (item as any).key
					} catch {
						// ignore
					}
				} else if (typeof item === 'object') {
					try {
						const fp = await CKeyManager.getKeyFingerprint(item as CryptoKey)
						if (fp === authorityFingerprint) return item as CryptoKey
					} catch {
						// ignore
					}
				}
			}
			return null
		}

		// Plain Record/Object lookup
		if (typeof trustedAuthorities === 'object') {
			const record = trustedAuthorities as Record<string, CryptoKey>
			if (record[authorityFingerprint]) {
				return record[authorityFingerprint]
			}
			for (const [keyFp, key] of Object.entries(record)) {
				if (keyFp === authorityFingerprint && key) return key
				if (key && typeof key === 'object') {
					try {
						const fp = await CKeyManager.getKeyFingerprint(key)
						if (fp === authorityFingerprint) return key
					} catch {
						// ignore
					}
				}
			}
		}

		return null
	}

	/**
	 * Signs a key-reset attestation using an authority ECDSA P-256 private key.
	 *
	 * Used by trusted recovery authorities or administrators to certify that
	 * an entity's pinned public key was legitimately superseded.
	 */
	static async signKeyResetAttestation(
		attestation: {
			version?: 1
			entityId: string
			oldFingerprint: string
			newFingerprint: string
			sequence: number
			issuedAt?: number
			expiresAt: number
			authorityFingerprint?: string
			reason?: string
		},
		authorityPrivateKey: CryptoKey,
		authorityPublicKey?: CryptoKey
	): Promise<ISignedKeyResetAttestation> {
		if (!attestation || typeof attestation !== 'object') {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a valid attestation object.')
		}
		if (!attestation.entityId || typeof attestation.entityId !== 'string') {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty entityId.')
		}
		if (!attestation.oldFingerprint || typeof attestation.oldFingerprint !== 'string') {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty oldFingerprint.')
		}
		if (!attestation.newFingerprint || typeof attestation.newFingerprint !== 'string') {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty newFingerprint.')
		}
		if (
			typeof attestation.sequence !== 'number' ||
			!Number.isInteger(attestation.sequence) ||
			attestation.sequence <= 0
		) {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a positive integer sequence.')
		}
		if (typeof attestation.expiresAt !== 'number' || Number.isNaN(attestation.expiresAt)) {
			throw new Error('[CKeyManager] signKeyResetAttestation requires a valid expiresAt timestamp.')
		}
		if (attestation.version !== undefined && attestation.version !== 1) {
			throw new Error('[CKeyManager] signKeyResetAttestation requires version: 1.')
		}

		let authorityFingerprint: string
		if (authorityPublicKey) {
			authorityFingerprint = await CKeyManager.getKeyFingerprint(authorityPublicKey)
			if (
				attestation.authorityFingerprint &&
				attestation.authorityFingerprint !== authorityFingerprint
			) {
				throw new Error(
					`[CKeyManager] Provided authorityFingerprint "${attestation.authorityFingerprint}" does not match authorityPublicKey fingerprint "${authorityFingerprint}".`
				)
			}
		} else if (attestation.authorityFingerprint) {
			authorityFingerprint = attestation.authorityFingerprint
		} else {
			// Derive public key from extractable private key
			const subtle = getSubtleCrypto()
			try {
				const jwk = await subtle.exportKey('jwk', authorityPrivateKey)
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
				authorityFingerprint = await CKeyManager.getKeyFingerprint(pubKey)
			} catch {
				throw new Error(
					'[CKeyManager] signKeyResetAttestation requires authorityPublicKey when authorityPrivateKey is non-extractable.'
				)
			}
		}

		const fullAttestation: IKeyResetAttestation = {
			version: 1,
			entityId: attestation.entityId,
			oldFingerprint: attestation.oldFingerprint,
			newFingerprint: attestation.newFingerprint,
			sequence: attestation.sequence,
			issuedAt: attestation.issuedAt ?? Date.now(),
			expiresAt: attestation.expiresAt,
			authorityFingerprint,
			...(attestation.reason !== undefined ? { reason: attestation.reason } : {})
		}

		const signature = await CKeyManager.sign(fullAttestation, authorityPrivateKey)

		return {
			attestation: fullAttestation,
			signature
		}
	}

	/**
	 * Cryptographically verifies a signed key reset attestation against trusted authorities.
	 * Validates schema version (strictly 1), authority signature, and time validity window.
	 */
	static async verifyAttestation(
		signedAttestation: ISignedKeyResetAttestation,
		trustedAuthorities: TTrustedAuthorities,
		options?: {
			clockSkewMs?: number
			maxExpirationWindowMs?: number
			now?: number
		}
	): Promise<IKeyResetAttestation> {
		if (!signedAttestation || !signedAttestation.attestation || !signedAttestation.signature) {
			throw new Error('[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Missing signed attestation or signature.')
		}

		const att = signedAttestation.attestation

		// Rule 0: Schema version check (strictly version 1)
		if (att.version !== 1) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Unsupported attestation version "${(att as any).version}". Expected version 1.`
			)
		}

		// Rule 1: Authority fingerprint must match trustedAuthorities and signature must verify
		const authorityKey = await CKeyManager.resolveAuthorityCryptoKey(
			trustedAuthorities,
			att.authorityFingerprint
		)
		if (!authorityKey) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Untrusted authority fingerprint "${att.authorityFingerprint}". Not in trusted authorities list.`
			)
		}

		const sigValid = await CKeyManager.verify(att, signedAttestation.signature, authorityKey)
		if (!sigValid) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Digital signature verification failed for authority "${att.authorityFingerprint}".`
			)
		}

		// Rule 2: Time window validation (issuedAt - clockSkew <= now <= expiresAt + clockSkew)
		const clockSkewMs = options?.clockSkewMs ?? 60_000
		const maxExpirationWindowMs = options?.maxExpirationWindowMs ?? 7 * 24 * 60 * 60 * 1000
		const now = options?.now ?? Date.now()

		if (typeof att.issuedAt !== 'number' || typeof att.expiresAt !== 'number') {
			throw new Error(
				'[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation missing valid issuedAt or expiresAt timestamps.'
			)
		}
		if (now < att.issuedAt - clockSkewMs) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation is not yet valid. Issued at ${att.issuedAt}, current time ${now} (clock skew tolerance ${clockSkewMs}ms).`
			)
		}
		if (now > att.expiresAt + clockSkewMs) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation has expired. Expired at ${att.expiresAt}, current time ${now} (clock skew tolerance ${clockSkewMs}ms).`
			)
		}
		if (
			maxExpirationWindowMs > 0 &&
			att.expiresAt - att.issuedAt > maxExpirationWindowMs + clockSkewMs
		) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation validity window (${att.expiresAt - att.issuedAt}ms) exceeds maximum allowable window (${maxExpirationWindowMs}ms).`
			)
		}

		return att
	}

	/**
	 * Verifies an incoming public key against the Key Pinning Store (TOFU),
	 * safely accepting legitimate key replacements accompanied by a valid signed reset attestation.
	 *
	 * Threat Model & Security Considerations:
	 * - Protects against: Substituted public keys from a compromised or rogue key directory after first contact.
	 * - Does not protect against: Initial contact substitution (TOFU attack), malicious JavaScript served by
	 *   the same origin, or client-side storage tampering via XSS. Pinning is defense-in-depth.
	 * - Authorities MUST be provisioned out-of-band (e.g. bundled app config), NEVER fetched dynamically from the key server.
	 *
	 * @param entityId - Peer or entity unique identifier
	 * @param publicKey - Presented public key (CryptoKey, SPKI Uint8Array/ArrayBuffer, or PEM/Base64 string)
	 * @param options - Pinning store, trusted authorities, and optional attestation resolver
	 */
	static async verifyAndPinKey(
		entityId: string,
		publicKey: CryptoKey | Uint8Array | ArrayBuffer | string,
		options: IVerifyAndPinOptions
	): Promise<IVerifyAndPinResult> {
		if (!entityId || typeof entityId !== 'string') {
			throw new Error('[CKeyManager] verifyAndPinKey requires a non-empty entityId string.')
		}
		if (!publicKey) {
			throw new Error('[CKeyManager] verifyAndPinKey requires a valid publicKey.')
		}
		if (!options?.store) {
			throw new Error('[CKeyManager] verifyAndPinKey requires options.store.')
		}
		if (!options?.trustedAuthorities) {
			throw new Error('[CKeyManager] verifyAndPinKey requires options.trustedAuthorities.')
		}

		const presentedFingerprint = await CKeyManager.getKeyFingerprint(publicKey)
		const now = options.now ?? Date.now()
		const clockSkewMs = options.clockSkewMs ?? 5 * 60 * 1000 // default 5 minutes
		const maxExpirationWindowMs = options.maxExpirationWindowMs ?? 7 * 24 * 60 * 60 * 1000 // default 7 days

		const currentPin = await options.store.get(entityId)

		// ── Case 1: First contact (TOFU - Trust On First Use) ────────────────
		if (currentPin === null) {
			const nextPin: IKeyPin = {
				entityId,
				fingerprint: presentedFingerprint,
				pinnedAt: now,
				attestationSequence: 0
			}
			const won = await options.store.compareAndSet(entityId, null, nextPin)
			if (won) {
				if (options.onPinChange) {
					await options.onPinChange({
						entityId,
						previousFingerprint: null,
						newFingerprint: presentedFingerprint,
						sequence: 0,
						type: 'tofu',
						timestamp: now
					})
				}
				return {
					trusted: true,
					firstUse: true,
					fingerprint: presentedFingerprint
				}
			}

			// Concurrency race: another process established the pin concurrently
			const racedPin = await options.store.get(entityId)
			if (racedPin && racedPin.fingerprint === presentedFingerprint) {
				return {
					trusted: true,
					firstUse: false,
					fingerprint: presentedFingerprint
				}
			}
			throw new Error(
				`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Concurrent key pin conflict for entity "${entityId}". Pinned "${racedPin?.fingerprint}", presented "${presentedFingerprint}".`
			)
		}

		// ── Case 2: Pinned key matches presented key ─────────────────────────
		if (currentPin.fingerprint === presentedFingerprint) {
			return {
				trusted: true,
				firstUse: false,
				fingerprint: presentedFingerprint
			}
		}

		// ── Case 3: Pinned key mismatch (Hard mismatch / Replacement) ────────
		if (!options.fetchAttestation) {
			throw new Error(
				`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Key pin mismatch for entity "${entityId}". Current pin "${currentPin.fingerprint}", presented "${presentedFingerprint}". No attestation resolver provided.`
			)
		}

		const signedAttestation = await options.fetchAttestation(
			entityId,
			currentPin.fingerprint,
			presentedFingerprint
		)

		if (!signedAttestation || !signedAttestation.attestation || !signedAttestation.signature) {
			throw new Error(
				`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Key pin mismatch for entity "${entityId}". Current pin "${currentPin.fingerprint}", presented "${presentedFingerprint}". Missing signed attestation.`
			)
		}

		// Verify attestation version (Rule 0), authority signature (Rule 1), and time window (Rule 5)
		const att = await CKeyManager.verifyAttestation(
			signedAttestation,
			options.trustedAuthorities,
			{ clockSkewMs, maxExpirationWindowMs, now }
		)

		// Rule 2: Entity ID must match
		if (att.entityId !== entityId) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation entityId "${att.entityId}" does not match target entity "${entityId}".`
			)
		}

		// Rule 3: Old fingerprint must match currently pinned fingerprint
		if (att.oldFingerprint !== currentPin.fingerprint) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation oldFingerprint "${att.oldFingerprint}" does not match current pin "${currentPin.fingerprint}".`
			)
		}

		// Rule 4: New fingerprint must match presented key fingerprint
		if (att.newFingerprint !== presentedFingerprint) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation newFingerprint "${att.newFingerprint}" does not match presented key fingerprint "${presentedFingerprint}".`
			)
		}

		// Rule 6: Sequence strictly increasing (replay / rollback protection)
		if (typeof att.sequence !== 'number' || !Number.isInteger(att.sequence)) {
			throw new Error(
				'[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation sequence must be an integer.'
			)
		}
		if (att.sequence <= currentPin.attestationSequence) {
			throw new Error(
				`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation sequence ${att.sequence} must be strictly greater than current pin sequence ${currentPin.attestationSequence} (replay/rollback protection).`
			)
		}

		// All 6 rules passed. Update pin atomically using compareAndSet
		const nextPin: IKeyPin = {
			entityId,
			fingerprint: presentedFingerprint,
			pinnedAt: now,
			attestationSequence: att.sequence
		}

		const updated = await options.store.compareAndSet(
			entityId,
			currentPin.fingerprint,
			nextPin
		)
		if (!updated) {
			throw new Error(
				`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Concurrent pin modification detected during reset for entity "${entityId}".`
			)
		}

		if (options.onPinChange) {
			await options.onPinChange({
				entityId,
				previousFingerprint: currentPin.fingerprint,
				newFingerprint: presentedFingerprint,
				sequence: att.sequence,
				type: 'attested_reset',
				timestamp: now
			})
		}

		return {
			trusted: true,
			firstUse: false,
			resetVerified: true,
			fingerprint: presentedFingerprint
		}
	}

	// ── Multi-KID Blind Index Search & Query Resolution (TASK-039) ─────────

	/**
	 * Validates the structural integrity and lifecycle rules of a blind-index keyring.
	 *
	 * Enforcement rules:
	 * - Keyring must be an object with string `activeKid` and `keys` dictionary.
	 * - Exactly one key in `keys` must have `status: 'active'`.
	 * - The active key's key ID must strictly match `activeKid`.
	 * - Every key must possess a valid HMAC `CryptoKey` instance.
	 *
	 * Throws `ERR_BIDX_KEYRING_INVALID` on any violation.
	 */
	static validateBlindIndexKeyring(keyring: IBlindIndexKeyring): void {
		if (!keyring || typeof keyring !== 'object') {
			throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must be a valid object.')
		}
		if (!keyring.activeKid || typeof keyring.activeKid !== 'string') {
			throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must define a non-empty activeKid string.')
		}
		if (!keyring.keys || typeof keyring.keys !== 'object' || Array.isArray(keyring.keys)) {
			throw new Error('[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring keys must be a dictionary object.')
		}

		if (!keyring.keys[keyring.activeKid]) {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: activeKid "${keyring.activeKid}" does not exist in keys dictionary.`)
		}

		const entries = Object.entries(keyring.keys)
		const activeEntries = entries.filter(([, v]) => v && v.status === 'active')

		if (activeEntries.length !== 1) {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Keyring must have exactly one active key (found ${activeEntries.length}).`)
		}

		if (activeEntries[0][0] !== keyring.activeKid) {
			throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Active key id "${activeEntries[0][0]}" does not match activeKid "${keyring.activeKid}".`)
		}

		for (const [kid, entry] of entries) {
			if (!entry || typeof entry !== 'object') {
				throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key entry "${kid}" must be an object.`)
			}
			if (entry.status !== 'active' && entry.status !== 'search-only' && entry.status !== 'retired') {
				throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key "${kid}" has invalid status "${(entry as any).status}". Must be 'active', 'search-only', or 'retired'.`)
			}
			if (!entry.key || !entry.key.algorithm || entry.key.algorithm.name !== 'HMAC') {
				throw new Error(`[CKeyManager] ERR_BIDX_KEYRING_INVALID: Key "${kid}" must be a valid HMAC CryptoKey.`)
			}
		}
	}

	/**
	 * Computes multi-token blind index candidates for search queries across key rotation lifecycles.
	 *
	 * Generates candidate tokens using the currently `active` key and all `search-only` keys.
	 * Normalization (Unicode NFKC -> trim -> lowercase) is 100% identical to write-time tokens.
	 * Returns a de-duplicated array of tokens with the active key's token first.
	 * Returns an empty array `[]` for null/empty inputs.
	 *
	 * @param value - Search term string or primitive
	 * @param keyring - Validated multi-KID blind index keyring
	 */
	static async computeMultiBlindIndex(
		value: any,
		keyring: IBlindIndexKeyring,
		options?: IBlindIndexOptions
	): Promise<string[]> {
		if (value === null || value === undefined) return []
		const normalized = normalizeFilterValue(value, options)
		if (!normalized) return []

		CKeyManager.validateBlindIndexKeyring(keyring)

		// 1. Compute active key token first
		const activeEntry = keyring.keys[keyring.activeKid]
		const activeToken = await CKeyManager.computeBlindIndex(value, activeEntry.key, options)

		// 2. Compute search-only key tokens
		const searchOnlyKids = Object.keys(keyring.keys).filter(
			kid => keyring.keys[kid].status === 'search-only'
		)

		const searchTokens = await Promise.all(
			searchOnlyKids.map(kid => CKeyManager.computeBlindIndex(value, keyring.keys[kid].key, options))
		)

		// 3. De-duplicate preserving active token first
		const seen = new Set<string>()
		const result: string[] = []

		if (activeToken) {
			seen.add(activeToken)
			result.push(activeToken)
		}

		for (const tok of searchTokens) {
			if (tok && !seen.has(tok)) {
				seen.add(tok)
				result.push(tok)
			}
		}

		return result
	}

	/**
	 * Computes the write-time blind index token using exclusively the currently active key.
	 *
	 * Used by data ingestion and re-indexing jobs.
	 *
	 * @param value - Ingest value string or primitive
	 * @param keyring - Validated multi-KID blind index keyring
	 */
	static async computeWriteBlindIndex(
		value: any,
		keyring: IBlindIndexKeyring,
		options?: IBlindIndexOptions
	): Promise<string> {
		if (value === null || value === undefined) return ''
		const normalized = normalizeFilterValue(value, options)
		if (!normalized) return ''

		CKeyManager.validateBlindIndexKeyring(keyring)

		const activeEntry = keyring.keys[keyring.activeKid]
		return await CKeyManager.computeBlindIndex(value, activeEntry.key, options)
	}
}

