import type { IKeyPair, IKDFOptions, IHKDFFromSecretOptions } from './types'
import { getSubtleCrypto, getRandomValues, resolveInfoBytes, textEncoder, toBase64 } from './cryptoUtils'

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
		algorithm: 'RSA-OAEP' | 'ECDH' = 'RSA-OAEP',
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
	 * Imports a private key from a PEM (PKCS#8) or base64 PKCS#8 string.
	 */
	static async importPrivateKeyFromPEM(
		pem: string,
		algorithm: 'RSA-OAEP' | 'ECDH' = 'RSA-OAEP',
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
		} else {
			// Fallback to AES-KW format
			wrapAlgorithm = 'AES-KW'
		}

		const wrappedBuffer = await subtle.wrapKey(format, keyToWrap, wrappingKey, wrapAlgorithm)
		return CKeyManager.toBase64(wrappedBuffer)
	}

	/**
	 * Unwraps a base64-encoded wrapped key using an unwrapping key (AES-KW or RSA-OAEP).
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
		if (unwrappingKey.algorithm.name === 'RSA-OAEP') {
			unwrapAlgorithm = { name: 'RSA-OAEP' }
		} else {
			unwrapAlgorithm = 'AES-KW'
		}

		try {
			return await subtle.unwrapKey(
				format,
				wrappedBytes as BufferSource,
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
}

