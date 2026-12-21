import type {
	IKDFOptions,
	IDerivedKeyResult,
	IPbkdf2DerivedKeyResult,
	IHKDFFromSecretOptions,
	IDomainDerivedKeys,
	IDeriveAuthAndEncryptionOptions
} from '../types'
import {
	getSubtleCrypto,
	resolveInfoBytes,
	textEncoder,
	resolveAndValidatePbkdf2Iterations,
	assertValidKeyMaterial,
	toKeyUint8Array
} from '../cryptoUtils'
import { resolveSalt, toBase64, randomBytes } from './encodingUtils'

/**
 * Derives a symmetric AES-GCM CryptoKey from a passphrase using PBKDF2 or HKDF.
 * Returns the derived CryptoKey, base64-encoded salt, and (for PBKDF2) the resolved iteration count.
 */
export async function deriveKey(
	passphrase: string | Uint8Array | ArrayBuffer,
	options: IKDFOptions & { kdf: 'pbkdf2' }
): Promise<IPbkdf2DerivedKeyResult>
export async function deriveKey(
	passphrase: string | Uint8Array | ArrayBuffer,
	options: IKDFOptions & { kdf: 'hkdf' }
): Promise<{ key: CryptoKey; salt: string }>
export async function deriveKey(
	passphrase: string | Uint8Array | ArrayBuffer,
	options: IKDFOptions
): Promise<IDerivedKeyResult>
export async function deriveKey(
	passphrase: string | Uint8Array | ArrayBuffer,
	options: IKDFOptions
): Promise<IDerivedKeyResult> {
	assertValidKeyMaterial(passphrase, {
		context: 'CKeyManager',
		allowFunction: false,
		allowCryptoKey: false,
		paramName: 'passphrase',
		emptyMessage: '[CKeyManager] Passphrase cannot be empty or undefined for key derivation.'
	})

	const subtle = getSubtleCrypto()

	// Resolve salt (Uint8Array) deterministically
	const saltBytes = resolveSalt(options.salt)

	const keyLength = options.keyLength || 256
	const hash = options.hash || 'SHA-256'
	const extractable = options.extractable === true

	const rawKeyBytes = typeof passphrase === 'string'
		? textEncoder.encode(passphrase)
		: toKeyUint8Array(passphrase)

	try {
		if (options.kdf === 'pbkdf2') {
			const iterations = resolveAndValidatePbkdf2Iterations({
				optionsIterations: options.iterations,
				optionsMaxAllowed: options.maxAllowedIterations,
				context: '[CKeyManager]'
			})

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
					iterations,
					hash
				},
				baseKey,
				{ name: 'AES-GCM', length: keyLength },
				extractable,
				['encrypt', 'decrypt']
			)

			return {
				key: derivedKey,
				salt: toBase64(saltBytes),
				iterations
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
				salt: toBase64(saltBytes)
			}
		}

		throw new Error(`[CKeyManager] Unsupported KDF strategy: ${String((options as { kdf?: unknown }).kdf)}`)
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
export async function deriveKeyFromSecret(
	secretKey: CryptoKey,
	options: IHKDFFromSecretOptions = {}
): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()

	let saltBytes: Uint8Array
	if (options.salt !== undefined) {
		saltBytes = resolveSalt(options.salt)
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
export async function deriveAuthAndEncryptionKeys(
	password: string | Uint8Array | ArrayBuffer,
	salt?: Uint8Array | ArrayBuffer | string,
	options: IDeriveAuthAndEncryptionOptions = {}
): Promise<IDomainDerivedKeys> {
	assertValidKeyMaterial(password, {
		context: 'CKeyManager',
		allowFunction: false,
		allowCryptoKey: false,
		paramName: 'password',
		emptyMessage: '[CKeyManager] Password cannot be empty or undefined for key derivation.'
	})

	const subtle = getSubtleCrypto()

	// Resolve salt (Uint8Array) deterministically or generate fresh 16-byte random salt
	let saltBytes: Uint8Array
	if (salt !== undefined) {
		saltBytes = resolveSalt(salt)
	} else {
		saltBytes = randomBytes(16)
	}
	const saltBase64 = toBase64(saltBytes)

	const iterations = resolveAndValidatePbkdf2Iterations({
		optionsIterations: options.iterations,
		optionsMaxAllowed: options.maxAllowedIterations,
		context: '[CKeyManager]'
	})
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
		: toKeyUint8Array(password)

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
			salt: saltBase64,
			iterations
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

