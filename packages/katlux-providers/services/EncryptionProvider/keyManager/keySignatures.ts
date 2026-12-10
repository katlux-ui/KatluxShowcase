import type {
	IKeyPair,
	IAccessGrant,
	ISignedGrant,
	IVerifyGrantOptions,
	IBlindIndexOptions,
	TKeyProvider
} from '../types'
import {
	getSubtleCrypto,
	textEncoder,
	canonicalizeJson,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	DEFAULT_PBKDF2_ITERATIONS,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	assertMaxAllowedIterations,
	assertValidKeyMaterial,
	isCryptoKeyLike,
	toKeyUint8Array
} from '../cryptoUtils'
import { fromBase64, toBase64 } from './encodingUtils'
import { normalizeFilterValue, type INormalizeOptions } from '../../utils/normalization'

/** Current blind-index HMAC framing protocol identifier (length-prefixed framing). */
export const BLIND_INDEX_FRAMING_VERSION = 'lp1' as const

/** Supported blind-index HMAC framing protocol versions. */
export type TBlindIndexFraming = typeof BLIND_INDEX_FRAMING_VERSION

/**
 * Validates that a blind-index framing identifier is supported.
 * Only length-prefixed `'lp1'` framing is supported; legacy unframed tokens are rejected
 * and must be re-indexed from AES-GCM ciphertext via `reencryptDataset` / `reencryptBatch`.
 */
export function assertSupportedBlindIndexFraming(framing: unknown): void {
	if (framing !== undefined && framing !== BLIND_INDEX_FRAMING_VERSION) {
		const err: Error & { code?: string } = new Error(
			`[CKeyManager] ERR_BIDX_UNSUPPORTED_FRAMING: Unsupported blind-index framing "${String(framing)}". Only length-prefixed "${BLIND_INDEX_FRAMING_VERSION}" framing is supported; legacy unframed tokens must be re-indexed from AES-GCM ciphertext via reencryptDataset.`
		)
		err.code = 'ERR_BIDX_UNSUPPORTED_FRAMING'
		throw err
	}
}

/**
 * Parameters that determine blind-index token compatibility across writers and queries.
 */
export interface IBlindIndexSchemeOptions extends INormalizeOptions {
	/** Whether tokens omit field+type domain separation (default: false -> 'field-type') */
	legacyUnscopedTokens?: boolean
	/** Framing protocol version (only length-prefixed 'lp1' is supported) */
	framing?: TBlindIndexFraming
	/** Whether `kid` is explicitly framed into HMAC input (default: false) */
	includeKidInHmac?: boolean
	/** Optional explicit `kid` if passed to `computeBlindIndex` */
	kid?: string
}

/**
 * Computes a canonical, deterministic scheme identifier covering HMAC framing, domain scope,
 * and normalization configuration (`locale`, `asciiFold`, `normalizerId`).
 * Persisting this identifier alongside blind-index columns makes normalization or scope drift detectable.
 */
export function computeBlindIndexSchemeId(options?: IBlindIndexSchemeOptions): string {
	assertSupportedBlindIndexFraming(options?.framing)
	const framing = options?.framing ?? BLIND_INDEX_FRAMING_VERSION
	const scope = options?.legacyUnscopedTokens ? 'unscoped' : 'field-type'
	const kidScope = (options?.includeKidInHmac || (options?.kid !== undefined && options.kid !== '')) ? '+kid' : ''
	const locale = options?.locale ? encodeURIComponent(options.locale) : 'default'
	const asciiFold = options?.asciiFold ? '1' : '0'
	const norm = options?.normalizerId
		? encodeURIComponent(options.normalizerId)
		: (typeof options?.normalizer === 'function' ? 'custom' : 'none')
	return `${framing}|scope=${scope}${kidScope}|locale=${locale}|asciiFold=${asciiFold}|norm=${norm}`
}

export const _bidxHmacKeyCache = new Map<string, CryptoKey>()

/**
 * Clears the in-memory memoization cache for derived blind-index HMAC CryptoKeys.
 */
export function clearBlindIndexKeyCache(): void {
	_bidxHmacKeyCache.clear()
}

/**
 * Generates an ECDSA P-256 signing key pair.
 */
export async function generateSigningKeyPair(
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	extractable: boolean = false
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
export async function generateECDSAKeyPair(
	curve: 'P-256' | 'P-384' | 'P-521' = 'P-256',
	extractable: boolean = false
): Promise<IKeyPair> {
	return generateSigningKeyPair(curve, extractable)
}

/**
 * Generates a deterministic SHA-256 fingerprint for a public key (SPKI or raw).
 * Formatted as `SHA256:<base64url>`.
 */
export async function getKeyFingerprint(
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
			rawBytes = fromBase64(b64)
		} else {
			// Base64 or plain string
			try {
				rawBytes = fromBase64(trimmed)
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
	const b64 = toBase64(hashBuffer)
	const b64url = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
	return `SHA256:${b64url}`
}

/**
 * Signs arbitrary data or JSON objects using an ECDSA P-256 private key.
 * Objects are automatically serialized via canonicalizeJson() before hashing.
 */
export async function sign(
	data: unknown,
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

	const namedCurve = (privateKey.algorithm as Partial<EcKeyAlgorithm>).namedCurve || 'P-256'
	const hashName = namedCurve === 'P-384' ? 'SHA-384' : namedCurve === 'P-521' ? 'SHA-512' : 'SHA-256'

	const signatureBuffer = await subtle.sign(
		{
			name: 'ECDSA',
			hash: { name: hashName }
		},
		privateKey,
		dataBytes as BufferSource
	)

	return toBase64(signatureBuffer)
}

/**
 * Verifies an ECDSA P-256 signature against original data or JSON object.
 */
export async function verify(
	data: unknown,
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
		const signatureBytes = fromBase64(signature)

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

		const namedCurve = (publicKey.algorithm as Partial<EcKeyAlgorithm>).namedCurve || 'P-256'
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
 *    Instead, it is stretched via PBKDF2 (default 600,000 iterations; lower to e.g. 100,000 on edge runtimes like
 *    Cloudflare Workers) and expanded with HKDF using an independent salt ('katlux-blind-index-salt-v1') and explicit
 *    domain separation info ('katlux-blind-index'). This prevents GPU dictionary attacks against the AES data key.
 * 3. Type Enforcement: If a CryptoKey is passed, enforces algorithm.name === 'HMAC'.
 */
export async function deriveBlindIndexHmacKey(
	keyMaterial: TKeyProvider | CryptoKey | undefined,
	options?: { kdfIterations?: number; maxAllowedIterations?: number }
): Promise<CryptoKey> {
	if (!keyMaterial) {
		throw new Error('[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind indexing requires a dedicated HMAC key.')
	}

	const resolvedKey: unknown = typeof keyMaterial === 'function'
		? await keyMaterial()
		: keyMaterial

	assertValidKeyMaterial(resolvedKey, {
		context: 'CKeyManager',
		allowFunction: false,
		allowCryptoKey: true,
		emptyMessage: '[CKeyManager] ERR_BIDX_MISSING_HMAC_KEY: Blind indexing requires a dedicated HMAC key.'
	})

	if (isCryptoKeyLike(resolvedKey)) {
		const cryptoKey = resolvedKey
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

		const targetIterations = options?.kdfIterations || DEFAULT_PBKDF2_ITERATIONS
		const maxAllowed = options?.maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		assertMaxAllowedIterations(targetIterations, maxAllowed, '[CKeyManager]')
		const cacheKey = `${getSafeKeyIdentifier(resolvedKey)}:${targetIterations}`
		const cachedKey = getLruCacheEntry(_bidxHmacKeyCache, cacheKey)
		if (cachedKey) {
			return cachedKey
		}

		// Stage 1: PBKDF2 stretching (600,000 iterations per OWASP recommendation; configurable for edge runtimes)
		const passphraseBytes = textEncoder.encode(resolvedKey)
		let masterBits: ArrayBuffer | undefined
		try {
			const baseKey = await subtle.importKey(
				'raw',
				passphraseBytes as BufferSource,
				'PBKDF2',
				false,
				['deriveBits']
			)

			const pbkdf2Salt = textEncoder.encode('katlux-blind-index-salt-v1') as BufferSource
			masterBits = await subtle.deriveBits(
				{
					name: 'PBKDF2',
					salt: pbkdf2Salt,
					iterations: targetIterations,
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

			setLruCacheEntry(_bidxHmacKeyCache, cacheKey, derivedHmacKey)
			return derivedHmacKey
		} finally {
			// Immediate zeroization of intermediate passphrase bytes and masterBits
			passphraseBytes.fill(0)
			if (masterBits) {
				new Uint8Array(masterBits).fill(0)
			}
		}
	}

	const rawBytes = toKeyUint8Array(resolvedKey as Uint8Array | ArrayBuffer | ArrayBufferView)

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
 * Computes a deterministic, length-prefixed, domain-separated HMAC-SHA256 blind index token.
 * Performs Unicode NFKC normalization, trimming, and lowercasing before computing the signature.
 *
 * Enforces cryptographic domain separation and unambiguous length-prefixed framing:
 * `token = HMAC("${bytes(kid)}:${kid}|${bytes(field)}:${field}|${bytes(type)}:${type}|${bytes(val)}:${normalizedValue}", key)`
 *
 * Convention on `kid`: `IBlindIndexKeyring` writers (`computeWriteBlindIndex`, `reencryptField`, `CSearchIndex`)
 * and `rewriteEncryptedFilters` intentionally omit `kid` from HMAC input because each `kid` in a keyring already
 * maps to a distinct HMAC key. Pass `options.kid` explicitly only if multiple logical key IDs share one raw HMAC key.
 *
 * @param value - The input string, number, or object to compute the blind index for.
 * @param hmacKey - CryptoKey configured for HMAC signing.
 * @param options - Normalization options and optional domain separation context ({ field?: string; type?: 'eq' | 'tri'; kid?: string; version?: string | number; versionTag?: string | boolean }).
 * @returns Lowercase hexadecimal HMAC-SHA256 blind index hash (or `${tag}:${hex}` when `versionTag` is enabled).
 */
export async function computeBlindIndex(
	value: unknown,
	hmacKey: CryptoKey,
	options?: IBlindIndexOptions
): Promise<string> {
	assertSupportedBlindIndexFraming((options as { framing?: unknown } | undefined)?.framing)
	if (value === null || value === undefined) return ''
	const normalized = normalizeFilterValue(value, options)
	if (!normalized) return ''
	if (!hmacKey || !hmacKey.algorithm || hmacKey.algorithm.name !== 'HMAC') {
		throw new Error('[CKeyManager] computeBlindIndex requires an HMAC CryptoKey.')
	}

	const frame = (part: string): string => `${textEncoder.encode(part).length}:${part}`
	const kidPart = options?.kid ?? ''
	const fieldPart = options?.field ?? ''
	const typePart = options?.type ?? 'eq'
	const inputToSign = `${frame(kidPart)}|${frame(fieldPart)}|${frame(typePart)}|${frame(normalized)}`

	const subtle = getSubtleCrypto()
	const signature = await subtle.sign('HMAC', hmacKey, textEncoder.encode(inputToSign) as BufferSource)
	const rawHex = Array.from(new Uint8Array(signature)).map(b => b.toString(16).padStart(2, '0')).join('')

	if (options?.versionTag) {
		const tag = typeof options.versionTag === 'string'
			? options.versionTag
			: (options.version !== undefined && options.version !== '' ? String(options.version) : 'v1')
		return `${tag}:${rawHex}`
	}

	return rawHex
}

/**
 * Signs a structured access grant, embedding signature and granter key fingerprint.
 */
export async function signGrant(
	grant: IAccessGrant,
	granterPrivateKey: CryptoKey,
	granterPublicKey?: CryptoKey
): Promise<ISignedGrant> {
	if (!grant || typeof grant !== 'object') {
		throw new Error('[CKeyManager] signGrant requires a valid grant object.')
	}

	let fingerprint: string
	if (granterPublicKey) {
		fingerprint = await getKeyFingerprint(granterPublicKey)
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
			fingerprint = await getKeyFingerprint(pubKey)
		} catch {
			throw new Error(
				'[CKeyManager] signGrant requires granterPublicKey when granterPrivateKey is non-extractable.'
			)
		}
	}

	const signature = await sign(grant, granterPrivateKey)

	return {
		grant: { ...grant },
		signature,
		fingerprint
	}
}

/**
 * Verifies the authenticity and integrity of a signed access grant against granter public key.
 */
export async function verifyGrant(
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
	const expectedFingerprint = await getKeyFingerprint(granterPublicKey)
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
	return await verify(signedGrant.grant, signedGrant.signature, granterPublicKey)
}

