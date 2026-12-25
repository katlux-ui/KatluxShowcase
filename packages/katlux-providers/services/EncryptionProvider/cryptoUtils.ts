/**
 * Shared cryptographic utilities for Web Crypto API access and random byte generation.
 * Internal module for Katlux Encryption Providers.
 */

/**
 * Resolves the SubtleCrypto instance from globalThis.
 * Throws a descriptive error if Web Crypto API is unavailable.
 */
export function getSubtleCrypto(): SubtleCrypto {
	if (globalThis?.crypto?.subtle) return globalThis.crypto.subtle
	const isInsecureContext = typeof window !== 'undefined' && window.isSecureContext === false
	const reason = isInsecureContext
		? 'The application is running in an insecure context (HTTP). Web Crypto API requires HTTPS or localhost.'
		: 'Requires Node.js 18+, Chrome 84+, Firefox 96+, or Safari 15+ in a secure context (HTTPS).'
	throw new Error(`[CryptoUtils] Web Crypto API (crypto.subtle) is unavailable. ${reason}`)
}

/**
 * Fills a typed array with cryptographically secure random values using crypto.getRandomValues.
 */
export function getRandomValues(array: Uint8Array): Uint8Array {
	if (globalThis?.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(array)
	throw new Error(
		'[CryptoUtils] crypto.getRandomValues is unavailable. ' +
		'Requires Node.js 18+ or a modern browser.'
	)
}

export const textEncoder = new TextEncoder()
export const textDecoder = new TextDecoder()

/**
 * Resolves an HKDF info / context parameter into a Uint8Array.
 * Safely preserves raw binary buffers (Uint8Array, ArrayBuffer) without string coercion.
 */
export function resolveInfoBytes(info?: string | Uint8Array | ArrayBuffer, fallback: string = ''): Uint8Array {
	if (!info) return textEncoder.encode(fallback)
	if (ArrayBuffer.isView(info)) {
		return new Uint8Array(info.buffer.slice(info.byteOffset, info.byteOffset + info.byteLength))
	}
	if (info instanceof ArrayBuffer) {
		return new Uint8Array(info.slice(0))
	}
	return textEncoder.encode(String(info))
}

/**
 * Safely assigns a property to a target object, preventing prototype pollution attacks
 * via __proto__, constructor, or prototype manipulation.
 */
export function safeSetProperty(target: Record<string, unknown>, key: string, value: unknown): void {
	if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
		Object.defineProperty(target, key, {
			value,
			writable: true,
			enumerable: true,
			configurable: true
		})
		return
	}
	target[key] = value
}

const FORBIDDEN_KEYRING_KIDS = new Set<string>([
	'__proto__',
	'constructor',
	'prototype',
	'toString',
	'valueOf',
	'hasOwnProperty',
	'isPrototypeOf',
	'propertyIsEnumerable',
	'toLocaleString',
	'__defineGetter__',
	'__defineSetter__',
	'__lookupGetter__',
	'__lookupSetter__'
])

/**
 * Returns `true` when `kid` is not a non-empty string or matches a JavaScript prototype /
 * `Object.prototype` property name (`__proto__`, `constructor`, `prototype`, `toString`, etc.).
 */
export function isForbiddenKeyringKid(kid: unknown): boolean {
	return typeof kid !== 'string' || kid.length === 0 || FORBIDDEN_KEYRING_KIDS.has(kid)
}

/**
 * Returns own, non-forbidden key identifiers (`kid`) present in a keyring dictionary or `Map`.
 */
export function getKeyringKids<T>(
	keyring: Record<string, T> | Map<string, T> | null | undefined
): string[] {
	if (!keyring || typeof keyring !== 'object') return []
	if (keyring instanceof Map) {
		const kids: string[] = []
		for (const k of keyring.keys()) {
			if (!isForbiddenKeyringKid(k)) kids.push(k)
		}
		return kids
	}
	return Object.keys(keyring).filter(k => !FORBIDDEN_KEYRING_KIDS.has(k))
}

/**
 * Checks whether `kid` is a safe, own entry in `keyring` (`Record` or `Map`),
 * enforcing `Object.hasOwn` and rejecting prototype keys (`__proto__`, `constructor`, `prototype`, `toString`, etc.).
 */
export function hasKeyringEntry<T>(
	keyring: Record<string, T> | Map<string, T> | null | undefined,
	kid: string | undefined | null
): boolean {
	if (!keyring || typeof keyring !== 'object' || isForbiddenKeyringKid(kid)) {
		return false
	}
	const key = kid as string
	if (keyring instanceof Map) {
		return keyring.has(key)
	}
	return Object.hasOwn(keyring, key)
}

/**
 * Centralized safe keyring lookup supporting both plain `Record<string, T>` dictionaries and `Map<string, T>`.
 * Enforces `Object.hasOwn` on plain objects and unconditionally rejects prototype keys
 * (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty`, etc.)
 * to prevent prototype-pollution / `Object.prototype` key-provider injection.
 */
export function lookupKeyringEntry<T>(
	keyring: Record<string, T> | Map<string, T> | null | undefined,
	kid: string | undefined | null
): T | undefined {
	if (!keyring || typeof keyring !== 'object' || isForbiddenKeyringKid(kid)) {
		return undefined
	}
	const key = kid as string
	if (keyring instanceof Map) {
		return keyring.get(key)
	}
	return Object.hasOwn(keyring, key) ? keyring[key] : undefined
}

/**
 * Resolves an own, prototype-safe keyring entry for `kid`, with optional single-key fallback
 * when an envelope omits an explicit `kid`.
 */
export function resolveKeyringEntry<T>(
	keyring: Record<string, T> | Map<string, T> | null | undefined,
	kid: string | undefined | null,
	options?: {
		fallbackToSingleKey?: boolean
		hasExplicitEnvelopeKid?: boolean
	}
): { kid: string; entry: T } | undefined {
	const direct = lookupKeyringEntry(keyring, kid)
	if (direct !== undefined && typeof kid === 'string') {
		return { kid, entry: direct }
	}
	if (options?.fallbackToSingleKey && !options.hasExplicitEnvelopeKid) {
		const kids = getKeyringKids(keyring)
		if (kids.length === 1) {
			const fallbackEntry = lookupKeyringEntry(keyring, kids[0])
			if (fallbackEntry !== undefined) {
				return { kid: kids[0], entry: fallbackEntry }
			}
		}
	}
	return undefined
}

/**
 * Checks whether two cryptographic keys, passphrases, or buffers represent the identical key material.
 * Used to enforce strict key isolation between data encryption keys and HMAC blind index keys.
 */
export function areKeysIdentical(key1: unknown, key2: unknown): boolean {
	if (!key1 || !key2) return false
	if (key1 === key2) return true
	if (typeof key1 === 'string' && typeof key2 === 'string') {
		return key1 === key2
	}
	if (key1 instanceof Uint8Array && key2 instanceof Uint8Array) {
		if (key1.byteLength !== key2.byteLength) return false
		for (let i = 0; i < key1.byteLength; i++) {
			if (key1[i] !== key2[i]) return false
		}
		return true
	}
	return false
}

/**
 * Converts an ArrayBuffer or Uint8Array into a Base64-encoded string.
 */
export function toBase64(buffer: ArrayBuffer | Uint8Array): string {
	const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
	if (typeof Buffer !== 'undefined') {
		return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
	}
	const CHUNK_SIZE = 0x2000 // 8KB safe chunking for high performance and stack safety
	let binary = ''
	for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
		const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.byteLength))
		binary += String.fromCharCode.apply(null, chunk as unknown as number[])
	}
	return btoa(binary)
}

let objKeyCounter = 0
const objKeyMap = new WeakMap<object, string>()

/**
 * Fast 64-bit FNV-1a hash formatted as a hex string.
 * Non-cryptographic, zero-allocation, synchronous hash used for safe heap cache indexing
 * without retaining plaintext secrets in compound Map keys.
 */
export function fastKeyHash(str: string): string {
	let h1 = 0xdeadbeef ^ 0
	let h2 = 0x41c6ce57 ^ 0
	for (let i = 0; i < str.length; i++) {
		const ch = str.charCodeAt(i)
		h1 = Math.imul(h1 ^ ch, 2654435761)
		h2 = Math.imul(h2 ^ ch, 1597334677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/**
 * Computes a collision-free, safe string identifier for a resolved key.
 * Hashes raw string passphrases to ensure secrets never reside in compound Map keys (Minor 8)
 * and resolves function outputs so multi-tenant SSR requests never collide on function references (Major 3).
 */
export function getSafeKeyIdentifier(rawKey: unknown): string {
	if (typeof rawKey === 'string') {
		return `h_${fastKeyHash(rawKey)}`
	}
	if (rawKey instanceof Uint8Array || rawKey instanceof ArrayBuffer) {
		return `b_${fastKeyHash(toBase64(rawKey))}`
	}
	if ((typeof rawKey === 'object' || typeof rawKey === 'function') && rawKey !== null) {
		let id = objKeyMap.get(rawKey)
		if (!id) {
			id = `__key_${++objKeyCounter}__`
			objKeyMap.set(rawKey, id)
		}
		return id
	}
	return '__default__'
}

/**
 * Returns a collision-free string identifier for a key provider or fallback key.
 * Uses a hashed identifier for strings and WeakMap for objects to prevent
 * cross-tenant cache collisions and avoid storing secrets in heap Map keys.
 */
export function getKeyIdentifier(keyProvider?: unknown, defaultKey?: unknown): string {
	const target = keyProvider ?? defaultKey
	return getSafeKeyIdentifier(target)
}

export const DEFAULT_KEY_CACHE_MAX_SIZE = 100

/**
 * Retrieves an entry from an LRU Map cache and refreshes its recency position.
 */
export function getLruCacheEntry<K, V>(cache: Map<K, V>, key: K): V | undefined {
	const value = cache.get(key)
	if (value !== undefined) {
		cache.delete(key)
		cache.set(key, value)
	}
	return value
}

/**
 * Inserts or updates an entry in a bounded LRU Map cache, evicting the least-recently-used
 * entry if the cache has reached `maxSize`.
 */
export function setLruCacheEntry<K, V>(
	cache: Map<K, V>,
	key: K,
	value: V,
	maxSize: number = DEFAULT_KEY_CACHE_MAX_SIZE,
	onEvict?: (evictedKey: K, evictedValue: V) => void
): void {
	if (cache.has(key)) {
		cache.delete(key)
	} else if (cache.size >= maxSize) {
		const oldestKey = cache.keys().next().value
		if (oldestKey !== undefined) {
			const oldestValue = cache.get(oldestKey)
			cache.delete(oldestKey)
			if (oldestValue !== undefined && onEvict) {
				onEvict(oldestKey, oldestValue)
			}
		}
	}
	cache.set(key, value)
}

/**
 * Detects whether an error thrown during ciphertext decryption is an authentication failure
 * (e.g. tag mismatch, invalid AAD, corrupted ciphertext) across Web Crypto and Node.js runtimes.
 * Conforms to W3C Web Cryptography API specification (OperationError) and Node.js crypto error codes.
 */
export const ERR_CRYPTO_DECRYPT_FAILED = 'ERR_CRYPTO_DECRYPT_FAILED'
export const ERR_AUTH_UNAUTHORIZED = 'ERR_AUTH_UNAUTHORIZED'
export const ERR_CRYPTO_TAG_MISMATCH = 'ERR_CRYPTO_TAG_MISMATCH'
export const ERR_CRYPTO_AUTH_FAILED = 'ERR_CRYPTO_AUTH_FAILED'

const KNOWN_AUTH_DECRYPT_ERROR_CODES = new Set([
	'ERR_CRYPTO_OPERATION_FAILED',
	'ERR_OSSL_EVP_BAD_DECRYPT',
	'ERR_CRYPTO_DECRYPT_FAILED',
	'ERR_AUTH_UNAUTHORIZED',
	'ERR_CRYPTO_TAG_MISMATCH',
	'ERR_CRYPTO_AUTH_FAILED',
	'ERR_STREAM_AUTH_FAILED'
])

/**
 * Detects whether an error thrown during ciphertext decryption is an authentication failure
 * (e.g. tag mismatch, invalid AAD, corrupted ciphertext) across Web Crypto and Node.js runtimes.
 * Conforms to W3C Web Cryptography API specification (OperationError) and Node.js crypto error codes.
 */
export function isAuthOrDecryptionError(err: unknown): boolean {
	if (!err || typeof err !== 'object') return false
	const errObj = err as { name?: unknown; code?: unknown; cause?: unknown; message?: unknown }
	// Standard W3C Web Cryptography API error for AES-GCM MAC validation failure
	if (errObj.name === 'OperationError') return true
	// Typed error codes across Node.js crypto and Katlux provider error contracts
	if (typeof errObj.code === 'string' && KNOWN_AUTH_DECRYPT_ERROR_CODES.has(errObj.code)) return true
	// Check underlying cause if wrapped
	if (errObj.cause && isAuthOrDecryptionError(errObj.cause)) return true

	// Strict discriminating runtime messages (avoid generic "decrypt", "tag", "mac" substring collisions)
	const msg = String(errObj.message || '').toLowerCase()
	return (
		msg.includes('operationerror') ||
		msg.includes('unable to authenticate data') ||
		msg.includes('authenticated additional data') ||
		msg.includes('authentication tag mismatch') ||
		msg.includes('mac check failed') ||
		msg.includes('bad decrypt') ||
		msg.includes('err_stream_auth_failed')
	)
}

/**
 * Serializes a JavaScript value to a deterministic, canonical JSON string conforming to RFC 8785 (JCS).
 * Guarantees consistent property sorting by UTF-16 code units, omission of undefined/symbol/function values,
 * standard ECMAScript number formatting (-0 serialized as 0), and detection of circular references.
 */
export function canonicalizeJson(value: unknown, seen: Set<object> = new Set()): string {
	if (value === undefined) {
		return ''
	}
	if (value === null || typeof value === 'boolean') {
		return JSON.stringify(value)
	}
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) return 'null'
		if (Object.is(value, -0)) return '0'
		return JSON.stringify(value)
	}
	if (typeof value === 'string') {
		return JSON.stringify(value)
	}
	if (typeof value === 'bigint') {
		throw new TypeError('Do not know how to serialize a BigInt')
	}
	if (typeof value === 'symbol' || typeof value === 'function') {
		return ''
	}

	if (typeof value === 'object') {
		const obj = value as Record<string, unknown> & { toJSON?: () => unknown }
		if (typeof obj.toJSON === 'function') {
			return canonicalizeJson(obj.toJSON(), seen)
		}
		if (seen.has(obj)) {
			throw new TypeError('Converting circular structure to JSON')
		}
		seen.add(obj)

		try {
			if (Array.isArray(obj)) {
				const items = obj.map(item => {
					if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
						return 'null'
					}
					const res = canonicalizeJson(item, seen)
					return res === '' ? 'null' : res
				})
				return `[${items.join(',')}]`
			}

			// Sort object keys by UTF-16 code unit values (RFC 8785 section 3.2.2)
			const keys = Object.keys(obj).sort()
			const entries: string[] = []
			for (const key of keys) {
				const val = obj[key]
				if (val === undefined || typeof val === 'function' || typeof val === 'symbol') {
					continue
				}
				const serialized = canonicalizeJson(val, seen)
				if (serialized !== '') {
					entries.push(`${JSON.stringify(key)}:${serialized}`)
				}
			}
			return `{${entries.join(',')}}`
		} finally {
			seen.delete(obj)
		}
	}

	return JSON.stringify(value)
}

export const MIN_PBKDF2_ITERATIONS = 1_000
export const DEFAULT_PBKDF2_ITERATIONS = 600_000
export const DEFAULT_MAX_ALLOWED_ITERATIONS = 1_000_000
export const DEFAULT_MAX_SALT_DERIVATIONS = 5

/**
 * Checks whether a KDF salt value is non-empty (non-whitespace string or non-zero-length binary buffer).
 */
export function hasNonEmptyKdfSalt(salt: unknown): boolean {
	if (salt === undefined || salt === null) return false
	if (typeof salt === 'string') {
		return salt.trim().length > 0
	}
	if (salt instanceof ArrayBuffer || ArrayBuffer.isView(salt)) {
		return salt.byteLength > 0
	}
	return false
}

export type TCodedError = Error & { code?: string }

function createCodedError(message: string, code: string): TCodedError {
	const err: TCodedError = new Error(message)
	err.code = code
	return err
}

/**
 * Enforces that salted KDF strategies (`pbkdf2`, `hkdf`) supply a valid non-empty salt.
 * Throws an Error with `code = 'ERR_MISSING_KDF_SALT'` when salt is absent or empty.
 */
export function assertValidKdfSalt(
	kdf: string | undefined,
	salt: unknown,
	context: string = '[CryptoUtils]'
): void {
	const normalizedKdf = typeof kdf === 'string' ? kdf.trim().toLowerCase() : ''
	if (normalizedKdf === 'pbkdf2' || normalizedKdf === 'hkdf') {
		if (!hasNonEmptyKdfSalt(salt)) {
			throw createCodedError(
				`${context} ERR_MISSING_KDF_SALT: Envelope with kdf "${kdf}" is missing a valid non-empty salt.`,
				'ERR_MISSING_KDF_SALT'
			)
		}
	}
}

/**
 * Validates that a requested PBKDF2 iteration count does not exceed the configured ceiling.
 * Throws an Error with `code = 'ERR_EXCESSIVE_KDF_ITERATIONS'` when `iterations > maxAllowed`.
 */
export function assertMaxAllowedIterations(
	iterations: number,
	maxAllowed: number = DEFAULT_MAX_ALLOWED_ITERATIONS,
	context: string = '[CKeyManager]'
): void {
	if (iterations > maxAllowed) {
		throw createCodedError(
			`${context} ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${iterations}) exceed maximum allowed ceiling of ${maxAllowed}.`,
			'ERR_EXCESSIVE_KDF_ITERATIONS'
		)
	}
}

/**
 * Unified PBKDF2 iteration floor & ceiling validator shared across all providers,
 * stream cipher, CKeyManager, and reencryptKeyring.
 * Rejects non-finite/non-integer/below-floor values with `ERR_INSUFFICIENT_KDF_ITERATIONS`
 * and above-ceiling values with `ERR_EXCESSIVE_KDF_ITERATIONS` instead of silently clamping.
 */
export function assertValidPbkdf2Iterations(
	iterations: unknown,
	options?: {
		minAllowed?: number
		maxAllowed?: number
		context?: string
	}
): number {
	const minAllowed = options?.minAllowed ?? MIN_PBKDF2_ITERATIONS
	const maxAllowed = options?.maxAllowed ?? DEFAULT_MAX_ALLOWED_ITERATIONS
	const context = options?.context ?? '[CryptoUtils]'

	if (typeof iterations !== 'number' || Number.isNaN(iterations)) {
		throw createCodedError(
			`${context} ERR_INSUFFICIENT_KDF_ITERATIONS: PBKDF2 iterations must be a finite integer >= ${minAllowed}. Received ${String(iterations)}.`,
			'ERR_INSUFFICIENT_KDF_ITERATIONS'
		)
	}

	assertMaxAllowedIterations(iterations, maxAllowed, context)

	if (!Number.isInteger(iterations) || iterations < minAllowed) {
		throw createCodedError(
			`${context} ERR_INSUFFICIENT_KDF_ITERATIONS: PBKDF2 iterations (${iterations}) are below the minimum allowed floor of ${minAllowed}.`,
			'ERR_INSUFFICIENT_KDF_ITERATIONS'
		)
	}

	return iterations
}

/**
 * Resolves the effective PBKDF2 iteration count from override, per-call options,
 * provider defaults, and `DEFAULT_PBKDF2_ITERATIONS` (using nullish coalescing so `0`/`NaN`
 * are never silently coerced), and strictly validates `[minAllowed, maxAllowed]`.
 */
export function resolveAndValidatePbkdf2Iterations(params: {
	iterationsOverride?: number
	optionsIterations?: number
	defaultIterations?: number
	optionsMaxAllowed?: number
	providerMaxAllowed?: number
	minAllowed?: number
	context?: string
}): number {
	const rawIterations =
		params.iterationsOverride ??
		params.optionsIterations ??
		params.defaultIterations ??
		DEFAULT_PBKDF2_ITERATIONS
	const maxAllowed =
		params.optionsMaxAllowed ??
		params.providerMaxAllowed ??
		DEFAULT_MAX_ALLOWED_ITERATIONS
	return assertValidPbkdf2Iterations(rawIterations, {
		minAllowed: params.minAllowed ?? MIN_PBKDF2_ITERATIONS,
		maxAllowed,
		context: params.context
	})
}

/**
 * @deprecated Use `resolveAndValidatePbkdf2Iterations`. Retained as an alias that enforces
 * strict floor/ceiling validation without silently clamping below-minimum values.
 */
export function resolveAndClampPbkdf2Iterations(params: {
	iterationsOverride?: number
	optionsIterations?: number
	defaultIterations?: number
	optionsMaxAllowed?: number
	providerMaxAllowed?: number
	minAllowed?: number
	context?: string
}): number {
	return resolveAndValidatePbkdf2Iterations(params)
}

/**
 * Unified inbound envelope KDF policy validator:
 * - Rejects saltless PBKDF2/HKDF envelopes with `ERR_MISSING_KDF_SALT`.
 * - Enforces PBKDF2 iteration floor (`MIN_PBKDF2_ITERATIONS`) and ceiling (`maxAllowedIterations`).
 */
export function assertValidKdfEnvelopePolicy(params: {
	kdf?: string
	salt?: unknown
	iterations?: unknown
	requireSalt?: boolean
	minAllowedIterations?: number
	maxAllowedIterations?: number
	context?: string
}): void {
	const context = params.context ?? '[CryptoUtils]'
	const normalizedKdf = typeof params.kdf === 'string' ? params.kdf.trim().toLowerCase() : undefined
	if (params.requireSalt !== false && (normalizedKdf === 'pbkdf2' || normalizedKdf === 'hkdf')) {
		assertValidKdfSalt(params.kdf, params.salt, context)
	}
	if (params.iterations !== undefined) {
		assertValidPbkdf2Iterations(params.iterations, {
			minAllowed: params.minAllowedIterations,
			maxAllowed: params.maxAllowedIterations,
			context
		})
	}
}

const SALT_BUDGET_SYM = Symbol('katluxSaltDerivationBudget')

export interface ISaltDerivationBudget {
	maxDistinctSalts: number
	hardCapSalts: number
	strict: boolean
	explicitLimit: boolean
	seenSalts: Set<string>
	queue: Promise<void>
}

/**
 * Escapes AAD delimiter characters (`%`, `|`, `:`, `=`, `,`) so user-supplied
 * record IDs, field names, and context values cannot collide with canonical AAD structure.
 */
export function escapeAadComponent(value: string): string {
	return value.replace(/[%|:=,]/g, ch => {
		switch (ch) {
			case '%': return '%25'
			case '|': return '%7C'
			case ':': return '%3A'
			case '=': return '%3D'
			case ',': return '%2C'
			default: return ch
		}
	})
}

/**
 * Extracts a record's primary key using standard Katlux primary key fallbacks
 * (`id`, `_id`, `uuid`, `key`), ignoring `null` and `undefined`.
 */
export function extractDefaultRowId<R = string | number>(row: unknown): R {
	if (row && typeof row === 'object') {
		const rec = row as Record<string, unknown>
		if (rec.id !== undefined && rec.id !== null) return rec.id as R
		if (rec._id !== undefined && rec._id !== null) return rec._id as R
		if (rec.uuid !== undefined && rec.uuid !== null) return rec.uuid as R
		if (rec.key !== undefined && rec.key !== null) return rec.key as R
	}
	return undefined as unknown as R
}

/**
 * Type-tags and delimiter-escapes an `aadFields` value so distinct JS types
 * (`null` vs `'null'`, `undefined` vs `''`, `7` vs `'7'`, objects) never collide.
 */
export function serializeAadFieldValue(val: unknown): string {
	if (val === undefined) return 'u:'
	if (val === null) return 'null:'
	if (typeof val === 'string') return `s:${escapeAadComponent(val)}`
	if (typeof val === 'number') return `n:${escapeAadComponent(Object.is(val, -0) ? '-0' : String(val))}`
	if (typeof val === 'boolean') return `b:${val ? 'true' : 'false'}`
	if (typeof val === 'bigint') return `bi:${escapeAadComponent(val.toString())}`
	if (typeof val === 'object') return `o:${escapeAadComponent(canonicalizeJson(val))}`
	return `x:${escapeAadComponent(String(val))}`
}

/**
 * Builds the canonical framed AAD string shared by field encryption and batch re-encryption.
 */
export function buildCanonicalFieldAad<T = unknown>(params: {
	data: T
	field: string
	baseAad?: string
	explicitAad?: string
	aadFields?: string[]
	recordId?: string | number
	getRowId?: (row: T) => string | number | undefined
	reqPart?: string
}): string {
	const escapedBase = params.baseAad ? escapeAadComponent(params.baseAad) : ''
	const escapedOpt = params.explicitAad ? `|opt:${escapeAadComponent(params.explicitAad)}` : ''

	let rawRecId: unknown
	if (params.recordId !== undefined && params.recordId !== null && params.recordId !== '') {
		rawRecId = params.recordId
	} else if (params.getRowId) {
		rawRecId = params.getRowId(params.data)
	} else {
		rawRecId = extractDefaultRowId(params.data)
	}
	const recId = rawRecId !== undefined && rawRecId !== null && rawRecId !== '' ? String(rawRecId) : ''
	const recordPart = recId ? `|record:${escapeAadComponent(recId)}` : ''

	let contextPart = ''
	if (params.aadFields && params.aadFields.length > 0 && params.data && typeof params.data === 'object') {
		const record = params.data as Record<string, unknown>
		const sortedFields = [...params.aadFields].sort()
		const parts: string[] = []
		for (const f of sortedFields) {
			parts.push(`${escapeAadComponent(f)}=${serializeAadFieldValue(record[f])}`)
		}
		contextPart = `|ctx:${parts.join(',')}`
	}

	return `aad:${escapedBase}${escapedOpt}${recordPart}${contextPart}|field:${escapeAadComponent(params.field)}${params.reqPart || ''}`
}

export interface ISaltBudgetCarrier {
	[SALT_BUDGET_SYM]?: ISaltDerivationBudget
	maxSaltDerivations?: number
	strict?: boolean
}

/**
 * Attaches a request/batch-scoped PBKDF2 distinct salt derivation budget to options
 * without adding enumerable string keys. Preserved across object-spread copies.
 */
export function attachSaltDerivationBudget<T extends ISaltBudgetCarrier | undefined>(
	options: T,
	providerMaxSaltDerivations?: number
): T & { [SALT_BUDGET_SYM]?: ISaltDerivationBudget } {
	if (options && options[SALT_BUDGET_SYM]) {
		return options as T & { [SALT_BUDGET_SYM]?: ISaltDerivationBudget }
	}
	const explicitVal = options?.maxSaltDerivations ?? providerMaxSaltDerivations
	const strict = Boolean(options?.strict)
	const maxDistinctSalts = explicitVal !== undefined ? Math.max(1, Math.floor(explicitVal)) : DEFAULT_MAX_SALT_DERIVATIONS
	const explicitLimit = explicitVal !== undefined
	const hardCapSalts = (strict || explicitLimit)
		? maxDistinctSalts
		: Math.max(maxDistinctSalts, Math.min(maxDistinctSalts * 4, 20))

	const budget: ISaltDerivationBudget = {
		maxDistinctSalts,
		hardCapSalts,
		strict,
		explicitLimit,
		seenSalts: new Set<string>(),
		queue: Promise.resolve()
	}

	const cloned: ISaltBudgetCarrier = options ? { ...options } : {}
	cloned[SALT_BUDGET_SYM] = budget
	return cloned as T & { [SALT_BUDGET_SYM]?: ISaltDerivationBudget }
}

export function getSaltDerivationBudget(options?: ISaltBudgetCarrier): ISaltDerivationBudget | undefined {
	return options ? options[SALT_BUDGET_SYM] : undefined
}

/**
 * Synchronously claims a PBKDF2 salt derivation slot for `saltKey` within a request/batch budget.
 * Rejects with `ERR_KDF_SALT_LIMIT_EXCEEDED` when distinct uncached salts exceed the budget cap.
 */
export function claimSaltDerivationSlotSync(options: ISaltBudgetCarrier | undefined, saltKey: string): void {
	const budget = getSaltDerivationBudget(options)
	if (!budget) return
	if (!saltKey) {
		throw createCodedError(
			'[CryptoUtils] ERR_MISSING_KDF_SALT: PBKDF2 salt derivation requires a non-empty salt key.',
			'ERR_MISSING_KDF_SALT'
		)
	}
	if (budget.seenSalts.has(saltKey)) return

	if (budget.seenSalts.size >= budget.hardCapSalts) {
		throw new Error(
			`[CryptoUtils] ERR_KDF_SALT_LIMIT_EXCEEDED: Batch decryption exceeded the maximum allowed distinct PBKDF2 salt derivations (${budget.hardCapSalts}).`
		)
	}
	budget.seenSalts.add(saltKey)
}

/**
 * Acquires a PBKDF2 salt derivation slot for `saltKey` within a request/batch budget.
 * Rejects immediately under strict mode or explicit caps, and safely serializes non-strict
 * overflow bursts up to `hardCapSalts` before rejecting with `ERR_KDF_SALT_LIMIT_EXCEEDED`.
 */
export async function acquireSaltDerivationSlot<R>(
	options: ISaltBudgetCarrier | undefined,
	saltKey: string,
	task: () => Promise<R>
): Promise<R> {
	const budget = getSaltDerivationBudget(options)
	if (!budget) {
		return task()
	}
	if (!saltKey) {
		throw createCodedError(
			'[CryptoUtils] ERR_MISSING_KDF_SALT: PBKDF2 salt derivation requires a non-empty salt key.',
			'ERR_MISSING_KDF_SALT'
		)
	}
	if (budget.seenSalts.has(saltKey)) {
		return task()
	}

	if (budget.seenSalts.size >= budget.hardCapSalts) {
		throw new Error(
			`[CryptoUtils] ERR_KDF_SALT_LIMIT_EXCEEDED: Batch decryption exceeded the maximum allowed distinct PBKDF2 salt derivations (${budget.hardCapSalts}).`
		)
	}

	const slotIndex = budget.seenSalts.size
	budget.seenSalts.add(saltKey)

	if (slotIndex < budget.maxDistinctSalts) {
		return task()
	}

	// Non-strict overflow within [maxDistinctSalts .. hardCapSalts): queue safely (concurrency = 1 + event loop yield)
	const run = async (): Promise<R> => {
		await new Promise(resolve => setTimeout(resolve, 0))
		return task()
	}
	const prev = budget.queue
	const next = prev.catch(() => undefined).then(run)
	budget.queue = next.then(() => undefined, () => undefined)
	return next
}

/**
 * Runs an async key derivation task inside `acquireSaltDerivationSlot` when `useSlotBudget` is true,
 * or directly when no PBKDF2 salt-budget slot is needed.
 */
export function runWithSaltDerivationSlot<R>(
	useSlotBudget: boolean,
	options: ISaltBudgetCarrier | undefined,
	saltKey: string,
	task: () => Promise<R>
): Promise<R> {
	return useSlotBudget
		? acquireSaltDerivationSlot(options, saltKey, task)
		: task()
}

/**
 * Resolves a salt-scoped key derivation from an LRU Promise cache (bounded to `maxSize`, default 100),
 * wrapping new PBKDF2 derivations in `acquireSaltDerivationSlot` and evicting failed promises.
 */
export async function resolveCachedSaltDerivation<T>(params: {
	cache: Map<string, Promise<T>>
	compoundKey: string
	deriveTask: () => Promise<T>
	useSlotBudget: boolean
	options?: ISaltBudgetCarrier
	onCacheHit?: () => void
	maxSize?: number
}): Promise<T> {
	const {
		cache,
		compoundKey,
		deriveTask,
		useSlotBudget,
		options,
		onCacheHit,
		maxSize = DEFAULT_KEY_CACHE_MAX_SIZE
	} = params
	let cached = getLruCacheEntry(cache, compoundKey)
	if (!cached) {
		const derivedPromise = runWithSaltDerivationSlot(useSlotBudget, options, compoundKey, deriveTask)
		cached = derivedPromise.catch(err => {
			cache.delete(compoundKey)
			throw err
		})
		setLruCacheEntry(cache, compoundKey, cached, maxSize)
	} else {
		onCacheHit?.()
	}
	return await cached
}

const ENCRYPTION_OPTION_KEYS = new Set([
	'key',
	'keys',
	'kid',
	'keyId',
	'activeKid',
	'allowedKids',
	'allowedAlgorithms',
	'algorithm',
	'hmacKey',
	'kdf',
	'kdfIterations',
	'kdfHash',
	'kdfSalt',
	'info',
	'allowInsecureKdf',
	'allowUnboundAadFallback',
	'maxAllowedIterations',
	'maxSaltDerivations',
	'pinningStore',
	'pinEntityId',
	'pinningOptions',
	'senderSigningPrivateKey',
	'senderVerifyPublicKey',
	'requireSenderSignature',
	'strict',
	'baseAad',
	'aadFields',
	'bindRequestContextAad',
	'aadStripQueryParams',
	'fields',
	'sync'
])

/**
 * Checks whether a value is a native or structurally valid WebCrypto `CryptoKey`.
 * Rejects plain options objects (e.g. `{ algorithm: 'AES-GCM', key: '...' }`) and JWK objects (`{ kty: 'oct', ... }`).
 */
export function isCryptoKeyLike(value: unknown): value is CryptoKey {
	if (!value || typeof value !== 'object') return false
	if (typeof CryptoKey !== 'undefined' && value instanceof CryptoKey) return true
	const candidate = value as Record<string, unknown>
	const validType = candidate.type === 'secret' || candidate.type === 'public' || candidate.type === 'private'
	const alg = candidate.algorithm
	return (
		validType &&
		typeof alg === 'object' &&
		alg !== null &&
		typeof (alg as Record<string, unknown>).name === 'string' &&
		(candidate.usages === undefined || Array.isArray(candidate.usages))
	)
}

/**
 * Checks whether a value is a pre-derived CBC symmetric key pair `{ encKey: CryptoKey, macKey: CryptoKey }`.
 */
export function isCbcCryptoKeyPair(value: unknown): value is { encKey: CryptoKey; macKey: CryptoKey } {
	if (!value || typeof value !== 'object') return false
	const candidate = value as Record<string, unknown>
	return isCryptoKeyLike(candidate.encKey) && isCryptoKeyLike(candidate.macKey)
}

/**
 * Checks whether a value is an asymmetric key container (`{ publicKey, privateKey }` or
 * `{ recipientPublicKey, recipientPrivateKey }`) with at least one valid `CryptoKey` and
 * no unrecognized or options-bag properties.
 */
export function isAsymmetricKeyPairLike(value: unknown): boolean {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false
	const proto = Object.getPrototypeOf(value)
	if (proto !== null && proto !== Object.prototype) return false
	const candidate = value as Record<string, unknown>
	const ownKeys = Object.keys(candidate)
	if (ownKeys.length === 0) return false
	let hasAny = false
	for (const k of ownKeys) {
		if (
			k !== 'publicKey' &&
			k !== 'privateKey' &&
			k !== 'recipientPublicKey' &&
			k !== 'recipientPrivateKey'
		) {
			return false
		}
		if (candidate[k] !== undefined) {
			if (!isCryptoKeyLike(candidate[k])) return false
			hasAny = true
		}
	}
	return hasAny
}

/**
 * Checks whether a value is an `ArrayBuffer` or `ArrayBufferView` (`Uint8Array`, Node `Buffer`, etc.).
 */
export function isBinaryKeyMaterial(value: unknown): value is Uint8Array | ArrayBuffer | ArrayBufferView {
	return value instanceof Uint8Array || value instanceof ArrayBuffer || ArrayBuffer.isView(value)
}

/**
 * Normalizes a validated `ArrayBuffer` or `ArrayBufferView` into a `Uint8Array` view.
 */
export function toKeyUint8Array(value: Uint8Array | ArrayBuffer | ArrayBufferView): Uint8Array {
	if (value instanceof Uint8Array) return value
	if (ArrayBuffer.isView(value)) {
		return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
	}
	return new Uint8Array(value)
}

/**
 * Detects whether a plain object looks like an encryption options bag (e.g. `{ key, kid, kdf }` or `{ keys, activeKid }`)
 * mistakenly passed as the `key` parameter.
 */
export function isEncryptionOptionsObject(value: unknown): boolean {
	if (
		!value ||
		typeof value !== 'object' ||
		Array.isArray(value) ||
		value instanceof Date ||
		value instanceof RegExp ||
		isBinaryKeyMaterial(value) ||
		isCryptoKeyLike(value)
	) {
		return false
	}
	const proto = Object.getPrototypeOf(value)
	if (proto !== null && proto !== Object.prototype) return false
	if (typeof (value as Record<string, unknown>).kty === 'string') return false
	return Object.keys(value as Record<string, unknown>).some((k) => ENCRYPTION_OPTION_KEYS.has(k))
}

export interface IValidateKeyMaterialOptions {
	/** Provider or module label for error prefixes, e.g. 'CWebCryptoEncryptionProvider' */
	context: string
	/** Allow a key-provider function (`() => TRawKey | Promise<TRawKey>`). Default: false */
	allowFunction?: boolean
	/** Allow a WebCrypto `CryptoKey`. Default: true */
	allowCryptoKey?: boolean
	/** Allow a pre-derived `{ encKey, macKey }` CryptoKey pair (for AES-CBC). Default: false */
	allowCbcKeyPair?: boolean
	/** Allow an asymmetric key pair container (`{ publicKey, privateKey }` / `{ recipientPublicKey, recipientPrivateKey }`). Default: false */
	allowAsymmetricKeyPair?: boolean
	/** Allow empty string or zero-byte buffer (e.g. when only validating type at construction). Default: false */
	allowEmpty?: boolean
	/** Custom error message for missing/empty key material */
	emptyMessage?: string
	/** Custom label for the parameter in error messages (default: 'key') */
	paramName?: string
}

function describeRuntimeType(value: unknown): string {
	if (value === null) return 'null'
	if (value === undefined) return 'undefined'
	if (Array.isArray(value)) return 'Array'
	if (typeof value === 'object') {
		const candidate = value as Record<string, unknown>
		if (typeof candidate.kty === 'string') return 'JWK object'
		if (value instanceof Date) return 'Date'
		if (value instanceof RegExp) return 'RegExp'
		const ctorName = value.constructor?.name
		if (ctorName && ctorName !== 'Object') return ctorName
		return 'plain object'
	}
	return typeof value
}

/**
 * Centralized runtime whitelist validator for cryptographic key material.
 *
 * Accepted types (strict whitelist):
 * - non-empty `string`
 * - non-empty `Uint8Array` / `ArrayBuffer` / `ArrayBufferView` (including Node `Buffer`)
 * - `CryptoKey` (when `allowCryptoKey !== false`)
 * - `{ encKey: CryptoKey, macKey: CryptoKey }` (when `allowCbcKeyPair === true`)
 * - `Function` (when `allowFunction === true`)
 *
 * Rejects plain objects, options bags, JWK objects, `Date`, numbers, booleans, arrays, etc.
 * with an explicit `ERR_INVALID_KEY_TYPE` error (and actionable guidance when an options object is passed).
 */
export function assertValidKeyMaterial(
	value: unknown,
	options: IValidateKeyMaterialOptions
): void {
	const {
		context,
		allowFunction = false,
		allowCryptoKey = true,
		allowCbcKeyPair = false,
		allowAsymmetricKeyPair = false,
		allowEmpty = false,
		emptyMessage,
		paramName = 'key'
	} = options

	if (value === undefined || value === null) {
		if (!allowEmpty) {
			throw new Error(
				emptyMessage ||
				`[${context}] No encryption ${paramName} or keyProvider was supplied. Key cannot be empty or undefined.`
			)
		}
		return
	}

	if (typeof value === 'string') {
		if (!allowEmpty && value.trim().length === 0) {
			throw new Error(
				emptyMessage ||
				`[${context}] No encryption ${paramName} or keyProvider was supplied. Key cannot be empty or undefined.`
			)
		}
		return
	}

	if (isBinaryKeyMaterial(value)) {
		if (!allowEmpty && value.byteLength === 0) {
			throw new Error(
				emptyMessage ||
				`[${context}] No encryption ${paramName} or keyProvider was supplied. Key buffer cannot be empty.`
			)
		}
		return
	}

	if (allowFunction && typeof value === 'function') {
		return
	}

	if (allowCryptoKey && isCryptoKeyLike(value)) {
		return
	}

	if (allowCbcKeyPair && isCbcCryptoKeyPair(value)) {
		return
	}

	if (allowAsymmetricKeyPair && isAsymmetricKeyPairLike(value)) {
		return
	}

	if (isEncryptionOptionsObject(value)) {
		throw new Error(
			`[${context}] ERR_INVALID_KEY_TYPE: Received an options object as the ${paramName} parameter. ` +
			`Use EncryptionProviderFactory.create(options) (or ${context}.create(options) / createEncryptionProvider(options)) for options-object configuration, ` +
			`or pass the key as the first argument and options as the second argument (new ${context}(key, options)).`
		)
	}

	const receivedType = describeRuntimeType(value)
	const acceptedList = [
		'string',
		'Uint8Array/ArrayBuffer',
		...(allowCryptoKey ? ['CryptoKey'] : []),
		...(allowCbcKeyPair ? ['{ encKey, macKey }'] : []),
		...(allowAsymmetricKeyPair ? ['{ publicKey, privateKey }'] : []),
		...(allowFunction ? ['function'] : [])
	].join(', ')

	if (receivedType === 'JWK object') {
		throw new Error(
			`[${context}] ERR_INVALID_KEY_TYPE: Unsupported ${paramName} type (JWK object). ` +
			`Import the JWK into a CryptoKey first (e.g. via crypto.subtle.importKey / CKeyManager), ` +
			`or provide one of: ${acceptedList}.`
		)
	}

	throw new Error(
		`[${context}] ERR_INVALID_KEY_TYPE: Unsupported ${paramName} type (${receivedType}). ` +
		`Expected one of: ${acceptedList}.`
	)
}

/**
 * Shared key-provider resolution and runtime key-type validation primitive.
 * Validates the key provider before invoking function providers and validates
 * the resolved key material against the strict key-type whitelist.
 */
export async function resolveValidatedRawKey(
	keyProvider: unknown,
	options: Omit<IValidateKeyMaterialOptions, 'allowFunction' | 'allowEmpty'> & {
		resolvedEmptyMessage?: string
	}
): Promise<string | Uint8Array | ArrayBuffer | ArrayBufferView | CryptoKey | { encKey: CryptoKey; macKey: CryptoKey }> {
	assertValidKeyMaterial(keyProvider, {
		...options,
		allowFunction: true,
		allowEmpty: true
	})
	const resolved = typeof keyProvider === 'function' ? await (keyProvider as () => unknown)() : keyProvider
	assertValidKeyMaterial(resolved, {
		...options,
		allowFunction: false,
		allowEmpty: false,
		emptyMessage: options.resolvedEmptyMessage ?? options.emptyMessage
	})
	return resolved as string | Uint8Array | ArrayBuffer | ArrayBufferView | CryptoKey | { encKey: CryptoKey; macKey: CryptoKey }
}

/**
 * Shared symmetric KDF allow-list and insecure-KDF (`kdf: 'none'`) policy validator.
 */
export function assertKdfStrategyAllowed(
	kdf: string,
	options: {
		context: string
		isEncrypt: boolean
		allowInsecureKdf?: boolean
		requireAllowInsecureForDecrypt?: boolean
		encryptErrorMessage?: string
		decryptErrorMessage?: string
	}
): asserts kdf is 'pbkdf2' | 'hkdf' | 'none' {
	const { context, isEncrypt, allowInsecureKdf = false, requireAllowInsecureForDecrypt = true } = options
	if (kdf !== 'pbkdf2' && kdf !== 'hkdf' && kdf !== 'none') {
		throw new Error(`[${context}] Unsupported KDF strategy: '${kdf}'. Expected 'pbkdf2', 'hkdf', or 'none'.`)
	}
	if (kdf === 'none') {
		if (isEncrypt) {
			const err: Error & { code?: string } = new Error(
				options.encryptErrorMessage ||
				`[${context}] ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`
			)
			err.code = 'ERR_INSECURE_KDF'
			throw err
		}
		if (requireAllowInsecureForDecrypt && !allowInsecureKdf) {
			const err: Error & { code?: string } = new Error(
				options.decryptErrorMessage ||
				`[${context}] ERR_INSECURE_KDF: Decrypting legacy envelopes with kdf: 'none' (or missing kdf) requires allowInsecureKdf: true.`
			)
			err.code = 'ERR_INSECURE_KDF'
			throw err
		}
	}
}

/**
 * Validates and imports a raw 256-bit binary key into a non-extractable WebCrypto AES-GCM `CryptoKey`.
 */
export async function importRawAesGcmKey(
	rawKey: Uint8Array | ArrayBuffer | ArrayBufferView,
	context: string
): Promise<CryptoKey> {
	const rawBytes = toKeyUint8Array(rawKey)
	if (rawBytes.byteLength !== 32) {
		throw new Error(
			`[${context}] Binary key for AES-GCM-256 must be exactly 32 bytes (256 bits). Received ${rawBytes.byteLength} bytes.`
		)
	}
	const subtle = getSubtleCrypto()
	return await subtle.importKey(
		'raw',
		rawBytes as BufferSource,
		{ name: 'AES-GCM' },
		false,
		['encrypt', 'decrypt']
	)
}

/**
 * Derives a legacy raw SHA-256 AES-GCM `CryptoKey` from a passphrase (decryption-only migration path)
 * while wiping both the UTF-8 passphrase bytes and intermediate digest buffer in `finally`.
 */
export async function deriveLegacySha256AesGcmKey(passphrase: string): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	const phraseBytes = textEncoder.encode(passphrase)
	let keyHash: ArrayBuffer
	try {
		keyHash = await subtle.digest('SHA-256', phraseBytes)
	} finally {
		phraseBytes.fill(0)
	}
	try {
		return await subtle.importKey(
			'raw',
			keyHash,
			{ name: 'AES-GCM' },
			false,
			['encrypt', 'decrypt']
		)
	} finally {
		new Uint8Array(keyHash).fill(0)
	}
}

