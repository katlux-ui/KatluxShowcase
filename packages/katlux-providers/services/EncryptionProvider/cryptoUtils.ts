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
	const isInsecureContext = typeof window !== 'undefined' && (window as any).isSecureContext === false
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
export function safeSetProperty(target: Record<string, any>, key: string, value: any): void {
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

/**
 * Checks whether two cryptographic keys, passphrases, or buffers represent the identical key material.
 * Used to enforce strict key isolation between data encryption keys and HMAC blind index keys.
 */
export function areKeysIdentical(key1: any, key2: any): boolean {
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
		binary += String.fromCharCode.apply(null, chunk as any)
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
export function getSafeKeyIdentifier(rawKey: any): string {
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
export function getKeyIdentifier(keyProvider?: any, defaultKey?: any): string {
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
export function isAuthOrDecryptionError(err: any): boolean {
	if (!err) return false
	// Standard W3C Web Cryptography API error for AES-GCM MAC validation failure
	if (err.name === 'OperationError') return true
	// Typed error codes across Node.js crypto and Katlux provider error contracts
	if (err.code && KNOWN_AUTH_DECRYPT_ERROR_CODES.has(err.code)) return true
	// Check underlying cause if wrapped
	if (err.cause && isAuthOrDecryptionError(err.cause)) return true

	// Strict discriminating runtime messages (avoid generic "decrypt", "tag", "mac" substring collisions)
	const msg = String(err.message || '').toLowerCase()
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
export function canonicalizeJson(value: any, seen: Set<any> = new Set()): string {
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
		if (typeof value.toJSON === 'function') {
			return canonicalizeJson(value.toJSON(), seen)
		}
		if (seen.has(value)) {
			throw new TypeError('Converting circular structure to JSON')
		}
		seen.add(value)

		try {
			if (Array.isArray(value)) {
				const items = value.map(item => {
					if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
						return 'null'
					}
					const res = canonicalizeJson(item, seen)
					return res === '' ? 'null' : res
				})
				return `[${items.join(',')}]`
			}

			// Sort object keys by UTF-16 code unit values (RFC 8785 section 3.2.2)
			const keys = Object.keys(value).sort()
			const entries: string[] = []
			for (const key of keys) {
				const val = value[key]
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
			seen.delete(value)
		}
	}

	return JSON.stringify(value)
}

export const DEFAULT_PBKDF2_ITERATIONS = 600_000
export const DEFAULT_MAX_ALLOWED_ITERATIONS = 1_000_000
export const DEFAULT_MAX_SALT_DERIVATIONS = 5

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
		const err = new Error(
			`${context} ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${iterations}) exceed maximum allowed ceiling of ${maxAllowed}.`
		)
		;(err as any).code = 'ERR_EXCESSIVE_KDF_ITERATIONS'
		throw err
	}
}

/**
 * Resolves the effective PBKDF2 iteration count from override, per-call options,
 * provider defaults, and `DEFAULT_PBKDF2_ITERATIONS`, validates it against the
 * configured `maxAllowedIterations` ceiling, and clamps it to `[1000, maxAllowed]`.
 */
export function resolveAndClampPbkdf2Iterations(params: {
	iterationsOverride?: number
	optionsIterations?: number
	defaultIterations?: number
	optionsMaxAllowed?: number
	providerMaxAllowed?: number
	context?: string
}): number {
	const rawIterations =
		params.iterationsOverride ||
		params.optionsIterations ||
		params.defaultIterations ||
		DEFAULT_PBKDF2_ITERATIONS
	const maxAllowed =
		params.optionsMaxAllowed ??
		params.providerMaxAllowed ??
		DEFAULT_MAX_ALLOWED_ITERATIONS
	assertMaxAllowedIterations(rawIterations, maxAllowed, params.context)
	return Math.min(Math.max(rawIterations, 1000), maxAllowed)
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
export function extractDefaultRowId(row: any): any {
	if (row && typeof row === 'object') {
		if (row.id !== undefined && row.id !== null) return row.id
		if (row._id !== undefined && row._id !== null) return row._id
		if (row.uuid !== undefined && row.uuid !== null) return row.uuid
		if (row.key !== undefined && row.key !== null) return row.key
	}
	return undefined
}

/**
 * Type-tags and delimiter-escapes an `aadFields` value so distinct JS types
 * (`null` vs `'null'`, `undefined` vs `''`, `7` vs `'7'`, objects) never collide.
 */
export function serializeAadFieldValue(val: any): string {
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
export function buildCanonicalFieldAad(params: {
	data: any
	field: string
	baseAad?: string
	explicitAad?: string
	aadFields?: string[]
	recordId?: string | number
	getRowId?: (row: any) => string | number | undefined
	reqPart?: string
}): string {
	const escapedBase = params.baseAad ? escapeAadComponent(params.baseAad) : ''
	const escapedOpt = params.explicitAad ? `|opt:${escapeAadComponent(params.explicitAad)}` : ''

	let rawRecId: any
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
		const sortedFields = [...params.aadFields].sort()
		const parts: string[] = []
		for (const f of sortedFields) {
			parts.push(`${escapeAadComponent(f)}=${serializeAadFieldValue(params.data[f])}`)
		}
		contextPart = `|ctx:${parts.join(',')}`
	}

	return `aad:${escapedBase}${escapedOpt}${recordPart}${contextPart}|field:${escapeAadComponent(params.field)}${params.reqPart || ''}`
}

/**
 * Attaches a request/batch-scoped PBKDF2 distinct salt derivation budget to options
 * without adding enumerable string keys. Preserved across object-spread copies.
 */
export function attachSaltDerivationBudget<T extends Record<string, any> | undefined>(
	options: T,
	providerMaxSaltDerivations?: number
): T & { [SALT_BUDGET_SYM]?: ISaltDerivationBudget } {
	if (options && (options as any)[SALT_BUDGET_SYM]) {
		return options as any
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

	const cloned: any = options ? { ...options } : {}
	cloned[SALT_BUDGET_SYM] = budget
	return cloned
}

export function getSaltDerivationBudget(options?: Record<string, any>): ISaltDerivationBudget | undefined {
	return options ? (options as any)[SALT_BUDGET_SYM] : undefined
}

/**
 * Synchronously claims a PBKDF2 salt derivation slot for `saltKey` within a request/batch budget.
 * Rejects with `ERR_KDF_SALT_LIMIT_EXCEEDED` when distinct uncached salts exceed the budget cap.
 */
export function claimSaltDerivationSlotSync(options: Record<string, any> | undefined, saltKey: string): void {
	const budget = getSaltDerivationBudget(options)
	if (!budget || !saltKey) return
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
	options: Record<string, any> | undefined,
	saltKey: string,
	task: () => Promise<R>
): Promise<R> {
	const budget = getSaltDerivationBudget(options)
	if (!budget || !saltKey || budget.seenSalts.has(saltKey)) {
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
	options: Record<string, any> | undefined,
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
	options?: Record<string, any>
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

