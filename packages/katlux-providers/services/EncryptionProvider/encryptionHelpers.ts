import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	IEncryptionOperationOptions,
	IFieldEncryptionContext,
	IKeyPair,
	IKeyPinningStore,
	INormalizeUrlOptions,
	IProviderEncryptionOptions,
	TAadScheme,
	TKeyProvider,
	TEncryptionAlgorithm
} from './types'
import { CKeyManager } from './CKeyManager'
import {
	textEncoder,
	textDecoder,
	escapeAadComponent,
	buildCanonicalFieldAad,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	assertValidKdfEnvelopePolicy,
	isForbiddenKeyringKid,
	hasKeyringEntry,
	lookupKeyringEntry,
	getKeyringKids,
	getSubtleCrypto
} from './cryptoUtils'

/** Converts an optional AAD string or binary view into a non-empty `Uint8Array`. */
export function aadToBytes(aad?: string | Uint8Array | ArrayBuffer): Uint8Array | undefined {
	if (!aad) return undefined
	const bytes = typeof aad === 'string'
		? textEncoder.encode(aad)
		: aad instanceof Uint8Array
			? aad
			: ArrayBuffer.isView(aad)
				? new Uint8Array((aad as ArrayBufferView).buffer, (aad as ArrayBufferView).byteOffset, (aad as ArrayBufferView).byteLength)
				: new Uint8Array(aad as ArrayBuffer)
	return bytes.byteLength > 0 ? bytes : undefined
}

/** Decodes a Base64 AES-GCM IV and enforces the standard 12-byte (96-bit) nonce length. */
export function decodeAndValidateAesGcmIv(
	iv: string | undefined,
	providerLabel: string = 'AEncryptionProvider'
): Uint8Array {
	if (!iv || typeof iv !== 'string') {
		throw new Error(`[${providerLabel}] Decryption rejected: missing IV in envelope`)
	}
	const ivBytes = CKeyManager.fromBase64(iv)
	if (ivBytes.byteLength !== 12) {
		throw new Error(`[${providerLabel}] IV must be exactly 12 bytes for AES-256-GCM`)
	}
	return ivBytes
}

/** Decodes and concatenates Base64/binary ciphertext with an optional detached auth tag. */
export function combineCiphertextAndTag(
	ciphertext: Uint8Array | string,
	tag?: Uint8Array | string,
	expectedTagLength: number = 16,
	providerLabel: string = 'AEncryptionProvider'
): Uint8Array {
	const ctBytes = typeof ciphertext === 'string' ? CKeyManager.fromBase64(ciphertext) : ciphertext
	if (!tag) return ctBytes
	const tagBytes = typeof tag === 'string' ? CKeyManager.fromBase64(tag) : tag
	if (expectedTagLength > 0 && tagBytes.length !== expectedTagLength) {
		throw new Error(`[${providerLabel}] Authentication tag must be exactly ${expectedTagLength} bytes for AES-256-GCM`)
	}
	const combined = new Uint8Array(ctBytes.length + tagBytes.length)
	combined.set(ctBytes, 0)
	combined.set(tagBytes, ctBytes.length)
	return combined
}

/** Serializes a JSON-compatible value into UTF-8 plaintext bytes for sealing. */
export function serializePlaintextToBytes(data: unknown): Uint8Array {
	const jsonString = JSON.stringify(data)
	return textEncoder.encode(jsonString)
}

/**
 * Decodes decrypted plaintext bytes into UTF-8, zeroes the plaintext buffer in `finally`,
 * and parses JSON while throwing a sanitized `SyntaxError` with zero plaintext leakage.
 */
export function parseDecryptedJsonSafely(
	decryptedBytes: ArrayBuffer | Uint8Array,
	providerLabel: string = 'AEncryptionProvider'
): unknown {
	const view = decryptedBytes instanceof Uint8Array ? decryptedBytes : new Uint8Array(decryptedBytes)
	let jsonString: string
	try {
		jsonString = textDecoder.decode(view)
	} finally {
		view.fill(0)
	}
	try {
		return JSON.parse(jsonString)
	} catch (err: unknown) {
		if (err instanceof SyntaxError) {
			throw new SyntaxError(`[${providerLabel}] Decryption failed: Malformed JSON payload.`, { cause: err })
		}
		throw err
	}
}

/** Normalizes low-level cipher/unwrap errors while preserving sanitized `SyntaxError` and tagged provider errors. */
export function normalizeDecryptError(
	err: unknown,
	providerLabel: string,
	fallbackMessage: string = 'Authentication tag mismatch or corrupted ciphertext'
): Error {
	if (err instanceof SyntaxError) {
		const sanitizedMsg = `[${providerLabel}] Decryption failed: Malformed JSON payload.`
		return err.message === sanitizedMsg ? err : new SyntaxError(sanitizedMsg)
	}
	const errObj = (err && typeof err === 'object')
		? (err as { message?: unknown; name?: unknown; code?: unknown })
		: undefined
	if (
		err instanceof Error &&
		typeof err.message === 'string' &&
		(err.message.startsWith(`[${providerLabel}]`) ||
			err.message.startsWith('[AEncryptionProvider]') ||
			err.message.startsWith('[CryptoUtils]'))
	) {
		return err
	}
	const msg = typeof errObj?.message === 'string' && errObj.message ? errObj.message : fallbackMessage
	const normalized: Error & { code?: unknown; cause?: unknown } = new Error(`[${providerLabel}] Decryption failed: ${msg}`)
	if (typeof errObj?.name === 'string' && errObj.name) normalized.name = errObj.name
	if (errObj?.code !== undefined) normalized.code = errObj.code
	normalized.cause = err
	return normalized
}

/** Determines whether an array contains at least one unencrypted entry in the configured `fields`. */
export function hasArrayUnencryptedField(
	items: unknown[],
	fields: string[],
	isEncryptedFn: (value: unknown) => boolean
): boolean {
	for (let i = 0; i < items.length; i++) {
		const item = items[i]
		if (item && typeof item === 'object') {
			const record = item as Record<string, unknown>
			for (let f = 0; f < fields.length; f++) {
				const val = record[fields[f]]
				if (val !== undefined && val !== null && !isEncryptedFn(val)) {
					return true
				}
			}
		}
	}
	return false
}

/**
 * Resolves the property keys of a plain object to encrypt individually under `fields`
 * or `valueEncryption: true`, or returns `null` when whole-value encryption applies.
 */
export function resolveRecordKeysToEncrypt(
	data: unknown,
	options: IEncryptionContext | undefined,
	isEncryptedFn: (value: unknown) => boolean
): string[] | null {
	if (!data || typeof data !== 'object' || ArrayBuffer.isView(data) || data instanceof ArrayBuffer) {
		return null
	}
	const record = data as Record<string, unknown>
	if (options?.fields && options.fields.length > 0) {
		return options.fields.filter(
			field =>
				Object.prototype.hasOwnProperty.call(record, field) &&
				record[field] !== undefined &&
				record[field] !== null &&
				!isEncryptedFn(record[field])
		)
	}
	if (options?.valueEncryption === true) {
		return Object.keys(record).filter(
			key => record[key] !== undefined && record[key] !== null && !isEncryptedFn(record[key])
		)
	}
	return null
}

/** Pure helper returning ordered field-level AAD fallback options when `allowUnboundAadFallback` is permitted. */
export function buildFieldAadFallbackOptions(
	boundOptions: IEncryptionContext,
	baseOptions: IEncryptionContext | undefined,
	fieldKey: string,
	options: IEncryptionContext | undefined,
	providerAllowUnboundAadFallback?: boolean
): IEncryptionContext[] {
	const allowFallback = !options?.strict && Boolean(options?.allowUnboundAadFallback ?? providerAllowUnboundAadFallback)
	if (!allowFallback) return []
	const fallbacks: IEncryptionContext[] = []
	if (options?.bindRequestContextAad === true && (options?.url || options?.method)) {
		fallbacks.push({
			...boundOptions,
			bindRequestContextAad: true
		})
		fallbacks.push(buildLegacyRequestContextOptions(boundOptions, fieldKey, options))
	}
	const hasBoundAad = boundOptions.aad !== baseOptions?.aad
	if (hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function') {
		fallbacks.push(baseOptions || {})
	}
	return fallbacks
}

export interface IPreparedRecordDecrypt {
	emptyStrictError?: Error
	targetKeys: string[]
	keysToDecrypt: string[]
	strictViolationKeys: string[]
}

/** Prepares field lists and strict-mode violation checks for record-level decryption. */
export function prepareRecordForDecrypt(
	item: Record<string, unknown>,
	options: IEncryptionContext | undefined,
	isEncryptedFn: (value: unknown) => boolean,
	providerLabel: string
): IPreparedRecordDecrypt {
	if (options?.strict && Object.keys(item).length === 0) {
		return {
			emptyStrictError: new Error(`[${providerLabel}] Strict decryption violation: empty object payload is not encrypted under strict mode.`),
			targetKeys: [],
			keysToDecrypt: [],
			strictViolationKeys: []
		}
	}
	const targetKeys = (options?.fields && options.fields.length > 0)
		? options.fields.filter(f => Object.prototype.hasOwnProperty.call(item, f))
		: Object.keys(item)
	const keysToDecrypt = targetKeys.filter(key => isEncryptedFn(item[key]))
	const unencryptedWhitelist = options?.strict ? new Set(options.unencryptedFields || []) : undefined
	const strictViolationKeys = unencryptedWhitelist
		? targetKeys.filter(key =>
			key !== '__decryptErrors' &&
			key !== '__encrypted' &&
			item[key] !== undefined &&
			item[key] !== null &&
			!isEncryptedFn(item[key]) &&
			!unencryptedWhitelist.has(key)
		)
		: []
	return { targetKeys, keysToDecrypt, strictViolationKeys }
}

/**
 * Deterministically normalizes a request URL for AAD context binding.
 * Preserves all query parameters by default (including `cb`, `timestamp`, `_`, and `_t`)
 * unless explicitly listed in `options.stripQueryParams`.
 */
export function normalizeUrl(rawUrl?: string, options?: INormalizeUrlOptions): string {
	if (!rawUrl || typeof rawUrl !== 'string') return ''
	const trimmed = rawUrl.trim()
	if (!trimmed) return ''

	const [withoutHash] = trimmed.split('#')
	let origin = ''
	let pathnameAndQuery = withoutHash

	const protocolMatch = withoutHash.match(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#]+)(.*)$/i)
	if (protocolMatch) {
		const scheme = protocolMatch[1].toLowerCase()
		let host = protocolMatch[2].toLowerCase()
		if (scheme === 'http://' && host.endsWith(':80')) host = host.slice(0, -3)
		else if (scheme === 'https://' && host.endsWith(':443')) host = host.slice(0, -4)
		origin = `${scheme}${host}`
		pathnameAndQuery = protocolMatch[3] || '/'
	}

	const qIndex = pathnameAndQuery.indexOf('?')
	let pathname = qIndex >= 0 ? pathnameAndQuery.slice(0, qIndex) : pathnameAndQuery
	const queryString = qIndex >= 0 ? pathnameAndQuery.slice(qIndex + 1) : ''

	if (!pathname.startsWith('/') && (origin || pathname.length > 0)) {
		pathname = '/' + pathname
	}
	pathname = pathname.replace(/\/+/g, '/')
	if (pathname.length > 1 && pathname.endsWith('/')) {
		pathname = pathname.slice(0, -1)
	}

	let normalizedQuery = ''
	if (queryString) {
		let exactStrip: Set<string> | undefined
		let prefixStrip: string[] | undefined
		if (options?.stripQueryParams) {
			exactStrip = new Set<string>()
			prefixStrip = []
			for (const param of options.stripQueryParams) {
				if (typeof param !== 'string') continue
				const normalizedParam = param.trim().toLowerCase()
				if (!normalizedParam) continue
				if (normalizedParam.endsWith('*') && normalizedParam.length > 1) {
					prefixStrip.push(normalizedParam.slice(0, -1))
				} else {
					exactStrip.add(normalizedParam)
				}
			}
		}

		const searchParams = new URLSearchParams(queryString)
		const entries: [string, string][] = []
		for (const [key, value] of searchParams.entries()) {
			if (exactStrip || prefixStrip) {
				const lowerKey = key.toLowerCase()
				if (exactStrip?.has(lowerKey) || prefixStrip?.some(prefix => lowerKey.startsWith(prefix))) {
					continue
				}
			}
			entries.push([key, value])
		}
		entries.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
		if (entries.length > 0) {
			const sortedParams = new URLSearchParams()
			for (const [k, v] of entries) sortedParams.append(k, v)
			normalizedQuery = '?' + sortedParams.toString()
		}
	}

	return `${origin}${pathname}${normalizedQuery}`
}

/** Resolves effective AAD string/bytes with optional outer transport request-context binding. */
export function resolveEffectiveAad(options?: IEncryptionContext): string | Uint8Array | ArrayBuffer | undefined {
	if (!options) return undefined

	let rawAad = options.aad
	if (typeof rawAad === 'function') {
		rawAad = rawAad(undefined, '')
	}
	if (rawAad === undefined && options.baseAad) {
		rawAad = options.baseAad
	}

	if (options.bindRequestContextAad === false) return rawAad

	const hasReqContext = Boolean(options.url || options.method)
	const normalizeOptions = options.aadStripQueryParams ? { stripQueryParams: options.aadStripQueryParams } : undefined
	if (rawAad) {
		if (options.bindRequestContextAad === true && hasReqContext) {
			const m = (options.method || 'POST').toUpperCase()
			const u = normalizeUrl(options.url, normalizeOptions)
			const baseAad = typeof rawAad === 'string'
				? rawAad
				: (rawAad instanceof Uint8Array || rawAad instanceof ArrayBuffer)
					? textDecoder.decode(rawAad)
					: String(rawAad)
			if (baseAad.includes(`|req:${m}:${u}`)) return baseAad
			return `${baseAad}|req:${m}:${u}`
		}
		return rawAad
	}

	if (options.bindRequestContextAad === true && hasReqContext) {
		const m = (options.method || 'POST').toUpperCase()
		const u = normalizeUrl(options.url, normalizeOptions)
		return `req:${m}:${u}`
	}

	return undefined
}

/** Internal symbol tagging contexts produced by canonical field AAD construction. */
const AAD_SCHEME_SYMBOL = Symbol('katlux.aadScheme')

/** Resolves the canonical AAD scheme identifier for newly sealed envelopes when AAD bytes are present. */
export function resolveAadScheme(
	options: IEncryptionContext | undefined,
	aadBytes: Uint8Array | undefined
): TAadScheme | undefined {
	if (!aadBytes || aadBytes.byteLength === 0) return undefined
	const taggedScheme = (options as Record<symbol, unknown> | undefined)?.[AAD_SCHEME_SYMBOL]
	if (taggedScheme === 'canonical-field-v1') {
		return 'canonical-field-v1'
	}
	if (options?.bindRequestContextAad === true && (options.url || options.method)) {
		return 'request-context-v1'
	}
	return 'explicit'
}

/**
 * Deterministically binds record ID, contextual sibling fields, and field name into persistent field AAD.
 * Intentionally decouples HTTP request context (`bindRequestContextAad: false`) so persisted field-level
 * ciphertexts encrypted over POST/PUT decrypt cleanly when subsequently fetched over GET.
 */
export function bindFieldAad(data: unknown, field: string, options?: IEncryptionContext): IEncryptionContext {
	let explicitAad: string | undefined
	if (options?.aad) {
		const recordData = (data && typeof data === 'object') ? (data as Record<string, unknown>) : undefined
		const raw = typeof options.aad === 'function' ? options.aad(recordData, field) : options.aad
		if (typeof raw === 'string') {
			explicitAad = raw
		} else if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
			explicitAad = textDecoder.decode(raw)
		} else if (raw !== undefined && raw !== null) {
			explicitAad = String(raw)
		}
	}

	const bound = {
		...options,
		bindRequestContextAad: false,
		aad: buildCanonicalFieldAad({
			data,
			field,
			baseAad: options?.baseAad,
			explicitAad,
			aadFields: options?.aadFields
		})
	} as IEncryptionContext & Record<symbol, unknown>
	bound[AAD_SCHEME_SYMBOL] = 'canonical-field-v1'
	return bound
}

/** Builds bound AAD options for single-scalar `encryptField`/`decryptField` calls. */
export function buildSingleFieldContextOptions(context?: IFieldEncryptionContext): IEncryptionContext {
	const field = context?.fieldName || 'field'
	const dummyData: Record<string, unknown> = {}
	if (context?.recordId !== undefined) {
		dummyData.id = context.recordId
	}

	const { aadFields, ...restContext } = context || {}
	const boundOptions: IEncryptionContext = { ...restContext }
	if (aadFields) {
		if (!Array.isArray(aadFields) && typeof aadFields === 'object') {
			Object.assign(dummyData, aadFields)
			boundOptions.aadFields = Object.keys(aadFields)
		} else if (Array.isArray(aadFields)) {
			boundOptions.aadFields = aadFields
			const ctxWithRecord = context as (IFieldEncryptionContext & { record?: Record<string, unknown> }) | undefined
			if (ctxWithRecord?.record) {
				Object.assign(dummyData, ctxWithRecord.record)
			}
		}
	}

	return bindFieldAad(dummyData, field, boundOptions)
}

function isAsyncThenable(val: unknown): val is PromiseLike<unknown> {
	return Boolean(val && (typeof val === 'object' || typeof val === 'function') && typeof (val as { then?: unknown }).then === 'function')
}

function isRawOrKeypairObject(key: unknown): boolean {
	if (!key) return false
	if (typeof CryptoKey !== 'undefined' && key instanceof CryptoKey) return true
	if (key instanceof ArrayBuffer && (key.byteLength === 32 || key.byteLength === 64)) return true
	if (ArrayBuffer.isView(key) && (key.byteLength === 32 || key.byteLength === 64)) return true
	if (typeof key === 'object') {
		const keyObj = key as Record<string, unknown>
		if ('algorithm' in keyObj || keyObj.type === 'secret' || keyObj.type === 'public' || keyObj.type === 'private') return true
		if ('encKey' in keyObj || 'macKey' in keyObj) {
			const hasEnc = 'encKey' in keyObj && keyObj.encKey !== undefined
			const hasMac = 'macKey' in keyObj && keyObj.macKey !== undefined
			return Boolean(
				(hasEnc || hasMac) &&
				(!hasEnc || isRawKeyOrCryptoKey(keyObj.encKey)) &&
				(!hasMac || isRawKeyOrCryptoKey(keyObj.macKey))
			)
		}
		if ('privateKey' in keyObj || 'publicKey' in keyObj) {
			return isRawKeyOrCryptoKey(keyObj.privateKey || keyObj.publicKey)
		}
	}
	return false
}

function classifyKeyEntropy(key: unknown): 'raw' | 'async' | 'other' {
	if (!key) return 'other'
	if (isRawOrKeypairObject(key)) return 'raw'
	if (typeof key === 'function') {
		try {
			const evaluated = (key as () => unknown)()
			if (isAsyncThenable(evaluated)) {
				Promise.resolve(evaluated).catch(() => {})
				return 'async'
			}
			return isRawKeyOrCryptoKey(evaluated) ? 'raw' : 'other'
		} catch {
			// ignore
		}
	}
	return 'other'
}

/** Detects whether a supplied key is a 32/64-byte raw symmetric key, keypair container, or WebCrypto CryptoKey. */
export function isRawKeyOrCryptoKey(key: unknown): boolean {
	return classifyKeyEntropy(key) === 'raw'
}

export interface IEnvelopeValidationConfig {
	defaultAllowedAlgorithms: TEncryptionAlgorithm[]
	allowedAlgorithms?: TEncryptionAlgorithm[]
	keys?: Record<string, TKeyProvider | IKeyPair>
	allowedKids?: string[]
	maxAllowedIterations?: number
	allowInsecureKdf?: boolean
	allowUnboundAadFallback?: boolean
	activeDecryptionKey?: unknown
}

/** Validates envelope metadata against algorithm whitelists, kids, AAD requirements, and strict KDF rules. */
export function validateEnvelopeMetadata(
	payload: unknown,
	options: IEncryptionContext | undefined,
	cfg: IEnvelopeValidationConfig
): Error | undefined {
	if (!payload || typeof payload !== 'object') return undefined
	const env = payload as Record<string, unknown>

	const expectedAad = Boolean(
		options?.aad !== undefined ||
		options?.baseAad !== undefined ||
		options?.bindRequestContextAad === true ||
		(options?.aadFields && options.aadFields.length > 0)
	)
	const allowUnboundFallback = !options?.strict && Boolean(options?.allowUnboundAadFallback ?? cfg.allowUnboundAadFallback)
	if (expectedAad && env.aad === false && !allowUnboundFallback) {
		const code = options?.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
		return new Error(`[AEncryptionProvider] ${code}: Envelope explicitly specifies aad=false but AAD is required.`)
	}

	const allowedAlgorithms = options?.allowedAlgorithms ?? cfg.allowedAlgorithms ?? (options?.strict ? cfg.defaultAllowedAlgorithms : undefined)
	if (allowedAlgorithms && allowedAlgorithms.length > 0) {
		const alg = env.alg
		if (typeof alg !== 'string' || !allowedAlgorithms.includes(alg as TEncryptionAlgorithm)) {
			return new Error(`[AEncryptionProvider] Algorithm mismatch: algorithm '${typeof alg === 'string' && alg ? alg : 'unknown'}' is not in allowedAlgorithms.`)
		}
	}

	const effectiveKeys = options?.keys || cfg.keys
	const effectiveAllowedKids = options?.allowedKids || cfg.allowedKids
	if (env.kid !== undefined && env.kid !== null && env.kid !== '') {
		if (typeof env.kid !== 'string' || isForbiddenKeyringKid(env.kid)) {
			return new Error(`[AEncryptionProvider] Unauthorized key: forbidden or invalid kid '${String(env.kid)}'.`)
		}
		if (effectiveKeys && !hasKeyringEntry(effectiveKeys, env.kid) && !effectiveAllowedKids?.includes(env.kid)) {
			return new Error(`[AEncryptionProvider] Unauthorized key: kid '${env.kid}' is not in allowedKids.`)
		}
	}
	const allowedKids = effectiveAllowedKids ?? (effectiveKeys ? getKeyringKids(effectiveKeys) : undefined)
	if (allowedKids && allowedKids.length > 0) {
		if (typeof env.kid === 'string' && env.kid && !allowedKids.includes(env.kid)) {
			return new Error(`[AEncryptionProvider] Unauthorized key: kid '${env.kid}' is not in allowedKids.`)
		}
		if (options?.strict && !env.kid) {
			return new Error(`[AEncryptionProvider] Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode.`)
		}
	}

	const maxAllowedIterations = options?.maxAllowedIterations ?? cfg.maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
	try {
		assertValidKdfEnvelopePolicy({
			kdf: typeof env.kdf === 'string' ? env.kdf : undefined,
			salt: env.salt,
			iterations: env.iter,
			requireSalt: true,
			maxAllowedIterations,
			context: '[AEncryptionProvider]'
		})
	} catch (err: unknown) {
		return err instanceof Error ? err : new Error(String(err))
	}

	if (options?.strict && !options?.allowInsecureKdf && !cfg.allowInsecureKdf) {
		const isAsymmetric = Boolean(
			env.wrappedKey ||
			env.epk ||
			(typeof env.alg === 'string' && (env.alg.startsWith('RSA') || env.alg.startsWith('ECDH')))
		)
		if (!isAsymmetric) {
			const kdf = env.kdf ? String(env.kdf).toLowerCase() : undefined
			if (kdf === 'none') {
				return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
			}
			if (!kdf) {
				// Function key providers (sync or async) are not invoked during metadata pre-validation
				// so user-supplied keyProvider callbacks execute only once per envelope during key resolution,
				// where _assertKdfAllowed enforces ERR_INSECURE_KDF for string passphrases.
				const activeKey = cfg.activeDecryptionKey
				if (typeof activeKey !== 'function' && !isRawOrKeypairObject(activeKey)) {
					return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
				}
			}
		}
	}

	return undefined
}

/** Handles per-field or per-payload decryption errors according to `onDecryptError`. */
export function handleDecryptError(
	err: Error,
	record: unknown,
	field: string,
	value: unknown,
	index: number | undefined,
	options?: IEncryptionContext
): unknown {
	if (record && typeof record === 'object' && record !== value) {
		const rec = record as Record<string, unknown>
		rec.__decryptErrors = {
			...((rec.__decryptErrors as Record<string, Error> | undefined) || {}),
			[field || '__payload']: err
		}
	}

	if (options?.onDecryptError === false || options?.onDecryptError === undefined) {
		throw err
	}
	if (typeof options.onDecryptError === 'function') {
		return options.onDecryptError({ record, field, value, error: err, index })
	}
	if (typeof options.onDecryptError === 'string') {
		return options.onDecryptError
	}
	if (options.onDecryptError === true) {
		return '[⚠ Decryption Error]'
	}
	throw err
}

/** Clones an object preserving its custom prototype chain if present. */
export function clonePreservingProto<T extends Record<string, unknown>>(item: T): T {
	const proto = Object.getPrototypeOf(item)
	return proto && proto !== Object.prototype
		? Object.assign(Object.create(proto), item)
		: { ...item }
}

export interface IResolvedDecryptionAad {
	aadBytes?: Uint8Array
	hasAad: boolean
	canUseUnboundFallback: boolean
}

/** Validates envelope AAD policy and resolves AAD bytes for decryption across all providers. */
export function resolveDecryptionAadOrThrow(
	providerLabel: string,
	payload: IEncryptedPayload,
	aad: string | Uint8Array | ArrayBuffer | undefined,
	options?: IEncryptionContext,
	providerAllowUnboundAadFallback?: boolean
): IResolvedDecryptionAad {
	const canUseUnboundFallback = !options?.strict && Boolean(options?.allowUnboundAadFallback ?? providerAllowUnboundAadFallback)
	const aadExpected = Boolean(
		aad ||
		options?.aad !== undefined ||
		options?.baseAad !== undefined ||
		options?.bindRequestContextAad === true ||
		(options?.aadFields && options.aadFields.length > 0)
	)

	if (aadExpected && !canUseUnboundFallback) {
		const errPrefix = options?.strict ? `[${providerLabel}] ERR_STRICT_AAD_VIOLATION:` : `[${providerLabel}] ERR_AAD_VIOLATION:`
		if (payload.aad === false) {
			throw new Error(`${errPrefix} Envelope explicitly specifies aad=false but AAD is required.`)
		}
		if (!aad) {
			throw new Error(`${errPrefix} Expected Authenticated Additional Data (AAD) is missing.`)
		}
	}

	if (payload.aad === true && !aad) {
		const errPrefix = options?.strict ? `[${providerLabel}] ERR_STRICT_AAD_VIOLATION:` : `[${providerLabel}]`
		throw new Error(`${errPrefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
	}

	const shouldApplyAad = payload.aad === true || (payload.aad !== false && aadExpected)
	if (shouldApplyAad && aad) {
		const aadBytes = aadToBytes(aad)
		if (aadBytes) {
			return { aadBytes, hasAad: true, canUseUnboundFallback }
		}
	}

	return { aadBytes: undefined, hasAad: false, canUseUnboundFallback }
}

/** Builds legacy request-context AAD string used prior to BUG-015 fix. */
export function buildLegacyRequestContextOptions(
	boundOptions: IEncryptionContext,
	fieldKey: string,
	options: IEncryptionContext
): IEncryptionContext {
	const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
	const escapedFieldKey = escapeAadComponent(fieldKey)
	const baseStr = String(boundOptions.aad || '').replace(/\|req:[^|]*$/, '')
	return {
		...boundOptions,
		bindRequestContextAad: false,
		aad: baseStr.replace(`|field:${escapedFieldKey}`, `${legacyReqPart}|field:${escapedFieldKey}`)
	}
}

export type IAsymmetricSecurityDefaults = Pick<
	IBaseEncryptionProviderOptions,
	| 'pinningStore'
	| 'pinEntityId'
	| 'senderPinEntityId'
	| 'pinningOptions'
	| 'senderSigningPrivateKey'
	| 'senderVerifyPublicKey'
	| 'requireSenderSignature'
	| 'recipientId'
	| 'signatureTtlMs'
	| 'maxSignatureAgeMs'
	| 'signatureClockSkewMs'
	| 'signatureNow'
>

export interface ISignatureEnvelopeContext {
	aadBytes?: Uint8Array
	recipient?: string
	now?: number
}

const DEFAULT_SIGNATURE_CLOCK_SKEW_MS = 5 * 60 * 1000

function assertExhaustiveKeys<TExpected>() {
	return <const TTuple extends readonly (keyof TExpected)[]>(
		keys: Exclude<keyof TExpected, TTuple[number]> extends never ? TTuple : never
	): TTuple => keys
}

function pickDefinedKeys<TSource extends object, TKey extends keyof TSource>(
	source: TSource | undefined,
	keys: readonly TKey[],
	target: Partial<Pick<TSource, TKey>> = {}
): Partial<Pick<TSource, TKey>> {
	if (!source) return target
	for (const key of keys) {
		const value = source[key]
		if (value !== undefined) {
			target[key] = value
		}
	}
	return target
}

/**
 * Exhaustive tuple of constructor/keyring/KDF/policy/asymmetric-security keys
 * forwarded from `IProviderEncryptionOptions` to provider constructors.
 */
export const PROVIDER_CONSTRUCTOR_OPTION_KEYS = assertExhaustiveKeys<IBaseEncryptionProviderOptions>()([
	'keys',
	'activeKid',
	'kid',
	'keyId',
	'allowedKids',
	'allowedAlgorithms',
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
	'senderPinEntityId',
	'pinningOptions',
	'senderSigningPrivateKey',
	'senderVerifyPublicKey',
	'requireSenderSignature',
	'recipientId',
	'signatureTtlMs',
	'maxSignatureAgeMs',
	'signatureClockSkewMs',
	'signatureNow'
])

/**
 * Exhaustive tuple of runtime operation keys forwarded from
 * `IProviderEncryptionOptions` into `IEncryptionContext`.
 */
export const ENCRYPTION_CONTEXT_KEYS = assertExhaustiveKeys<IEncryptionOperationOptions>()([
	...PROVIDER_CONSTRUCTOR_OPTION_KEYS,
	'key',
	'bindRequestContextAad',
	'aadStripQueryParams',
	'fields',
	'unencryptedFields',
	'strict',
	'onDecryptError',
	'aad',
	'aadFields',
	'baseAad',
	'valueEncryption',
	'publicKey',
	'privateKey',
	'recipientPublicKey',
	'recipientPrivateKey',
	'curve'
])

/** Extracts defined constructor options for `AEncryptionProvider` subclasses, preserving `kid || keyId` fallback. */
export function pickProviderOptions(options?: IProviderEncryptionOptions): IBaseEncryptionProviderOptions {
	const picked: IBaseEncryptionProviderOptions = pickDefinedKeys(options, PROVIDER_CONSTRUCTOR_OPTION_KEYS)
	const effectiveKid = options?.kid || options?.keyId
	if (effectiveKid) {
		picked.kid = effectiveKid
	}
	return picked
}

/** Extracts defined `IEncryptionContext` fields from `IProviderEncryptionOptions` plus optional request/url metadata. */
export function pickEncryptionContext(
	options?: IProviderEncryptionOptions,
	overrides?: Pick<IEncryptionContext, 'url' | 'method' | 'isServer'>
): IEncryptionContext {
	const ctx: IEncryptionContext = {}
	if (overrides) {
		pickDefinedKeys(overrides, ['url', 'method', 'isServer'] as const, ctx)
	}
	return pickDefinedKeys(options, ENCRYPTION_CONTEXT_KEYS, ctx)
}

function buildSignableEnvelope(
	payload: IEncryptedPayload,
	context?: { aadBytes?: Uint8Array; recipient?: string }
): Record<string, unknown> {
	const signable: Record<string, unknown> = {
		__encrypted: payload.__encrypted,
		ciphertext: payload.ciphertext,
		alg: payload.alg
	}
	const optionalKeys: (keyof IEncryptedPayload)[] = [
		'iv', 'salt', 'kdf', 'iter', 'tag', 'wrappedKey', 'sharedKey', 'epk', 'kid', 'aad', 'aadScheme',
		'recipient', 'signedAt', 'signatureExpiresAt', 'sigNonce'
	]
	for (const k of optionalKeys) {
		if (payload[k] !== undefined) {
			signable[k] = payload[k]
		}
	}
	if (context?.recipient !== undefined) {
		signable.recipient = context.recipient
	}
	if (context?.aadBytes && context.aadBytes.byteLength > 0) {
		signable.aadValue = CKeyManager.toBase64(context.aadBytes)
	}
	return signable
}

function resolvePinningStoreOrThrow(
	providerLabel: string,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults
): IKeyPinningStore | undefined {
	const store = options?.pinningStore ?? options?.pinningOptions?.store ?? defaults?.pinningStore ?? defaults?.pinningOptions?.store
	if (store) return store

	const hasPinningConfig =
		options?.pinningStore !== undefined ||
		defaults?.pinningStore !== undefined ||
		options?.pinEntityId !== undefined ||
		defaults?.pinEntityId !== undefined ||
		options?.senderPinEntityId !== undefined ||
		defaults?.senderPinEntityId !== undefined ||
		options?.pinningOptions !== undefined ||
		defaults?.pinningOptions !== undefined

	if (hasPinningConfig) {
		throw new Error(
			`[${providerLabel}] ERR_KEY_PINNING_STORE_MISSING: Key pinning options were configured without a backing pinningStore. Supply pinningStore (or pinningOptions.store) to enable key pinning.`
		)
	}
	return undefined
}

/** Executes TOFU key pinning verification via CKeyManager.verifyAndPinKey for a recipient or sender public key. */
export async function verifyPinnedKey(
	publicKey: CryptoKey,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults,
	config?: { providerLabel?: string; entityId?: string; entityRole?: 'recipient' | 'sender' }
): Promise<void> {
	const providerLabel = config?.providerLabel || 'AEncryptionProvider'
	const store = resolvePinningStoreOrThrow(providerLabel, options, defaults)
	if (!store) return

	const entityRole = config?.entityRole || 'recipient'
	const rawEntityId = config?.entityId !== undefined
		? config.entityId
		: (entityRole === 'sender'
			? (options?.senderPinEntityId ?? defaults?.senderPinEntityId ?? options?.pinEntityId ?? defaults?.pinEntityId)
			: (options?.pinEntityId ?? defaults?.pinEntityId))
	const entityId = typeof rawEntityId === 'string' ? rawEntityId.trim() : ''
	if (!entityId) {
		throw new Error(
			`[${providerLabel}] ERR_KEY_PINNING_ENTITY_ID_MISSING: Key pinning requires an explicit non-empty ${entityRole === 'sender' ? 'senderPinEntityId or pinEntityId' : 'pinEntityId'} (cannot default to kid or 'default').`
		)
	}

	const mergedPinningOpts = {
		...defaults?.pinningOptions,
		...options?.pinningOptions
	}
	await CKeyManager.verifyAndPinKey(entityId, publicKey, {
		...mergedPinningOpts,
		store,
		trustedAuthorities: mergedPinningOpts.trustedAuthorities ?? []
	})
}

/** Executes TOFU key pinning verification via CKeyManager.verifyAndPinKey when key pinning is configured. */
export async function verifyPinnedRecipientKey(
	publicKey: CryptoKey,
	_kid: string | undefined,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults,
	providerLabel: string = 'AEncryptionProvider'
): Promise<void> {
	await verifyPinnedKey(publicKey, options, defaults, { providerLabel, entityRole: 'recipient' })
}

/** Signs an outbound RSA/ECDH envelope with ECDSA (binding AAD value, recipient, and freshness) when senderSigningPrivateKey is configured. */
export async function signAsymmetricEnvelope(
	envelope: IEncryptedPayload,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults,
	context?: ISignatureEnvelopeContext
): Promise<IEncryptedPayload> {
	const signingKey = options?.senderSigningPrivateKey ?? defaults?.senderSigningPrivateKey
	if (!signingKey) return envelope

	const explicitRecipient = options?.recipientId ?? defaults?.recipientId
	const rawRecipient = explicitRecipient ?? context?.recipient ?? envelope.recipient
	const recipient = typeof rawRecipient === 'string' ? rawRecipient.trim() : ''
	if (!recipient) {
		throw new Error(
			'[AEncryptionProvider] ERR_SENDER_SIGNATURE_RECIPIENT_MISSING: Cannot sign envelope without a recipient identity or recipient public key fingerprint.'
		)
	}

	const now = options?.signatureNow ?? defaults?.signatureNow ?? context?.now ?? Date.now()
	if (typeof now !== 'number' || !Number.isFinite(now) || now <= 0) {
		throw new Error('[AEncryptionProvider] ERR_SENDER_SIGNATURE_CONFIG_INVALID: signatureNow must be a positive finite epoch timestamp.')
	}

	const ttlMs = options?.signatureTtlMs ?? defaults?.signatureTtlMs
	if (ttlMs !== undefined && (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0)) {
		throw new Error('[AEncryptionProvider] ERR_SENDER_SIGNATURE_CONFIG_INVALID: signatureTtlMs must be a positive finite number.')
	}

	const sigNonce = CKeyManager.toBase64(CKeyManager.randomBytes(16))
	const stampedEnvelope: IEncryptedPayload = {
		...envelope,
		recipient,
		signedAt: now,
		sigNonce,
		...(ttlMs !== undefined ? { signatureExpiresAt: now + ttlMs } : {})
	}

	const aadBytes = context?.aadBytes !== undefined
		? context.aadBytes
		: aadToBytes(resolveEffectiveAad(options))

	const signature = await CKeyManager.sign(
		buildSignableEnvelope(stampedEnvelope, { aadBytes, recipient }),
		signingKey
	)
	return { ...stampedEnvelope, signature }
}

/** Verifies an inbound RSA/ECDH envelope's ECDSA sender signature (fail-closed when senderVerifyPublicKey or senderPinEntityId is configured). */
export async function verifyAsymmetricEnvelopeSignature(
	providerLabel: string,
	payload: IEncryptedPayload,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults,
	context?: ISignatureEnvelopeContext
): Promise<void> {
	// Fail closed whenever key-pinning options are supplied without a backing store
	const pinningStore = resolvePinningStoreOrThrow(providerLabel, options, defaults)

	const verifyKey = options?.senderVerifyPublicKey ?? defaults?.senderVerifyPublicKey
	const hasSenderPinEntityId =
		options?.senderPinEntityId !== undefined ||
		defaults?.senderPinEntityId !== undefined

	if (hasSenderPinEntityId && !verifyKey) {
		throw new Error(
			`[${providerLabel}] ERR_SENDER_SIGNATURE_KEY_MISSING: senderVerifyPublicKey is required when senderPinEntityId is configured.`
		)
	}

	const explicitRequire = options?.requireSenderSignature ?? defaults?.requireSenderSignature
	// Fail closed by default: configuring senderVerifyPublicKey automatically enforces
	// mandatory signature verification without requiring requireSenderSignature: true.
	// Under strict mode, a configured senderVerifyPublicKey can never be bypassed.
	const requireSig = options?.strict
		? Boolean(verifyKey) || explicitRequire === true
		: (explicitRequire ?? Boolean(verifyKey))

	const hasSignature = typeof payload.signature === 'string' && payload.signature.trim().length > 0

	if (requireSig && !hasSignature) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_MISSING: Envelope is missing required sender signature.`)
	}

	if (!hasSignature) {
		if (payload.signature !== undefined && verifyKey) {
			throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_INVALID: Envelope sender signature is malformed.`)
		}
		return
	}

	if (!verifyKey) {
		if (requireSig) {
			throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_KEY_MISSING: senderVerifyPublicKey is required to verify envelope signature.`)
		}
		return
	}

	// Verify / pin sender's verification public key if a pinning store is configured
	if (pinningStore) {
		await verifyPinnedKey(verifyKey, options, defaults, { providerLabel, entityRole: 'sender' })
	}

	// Validate freshness configuration and envelope freshness fields
	const now = options?.signatureNow ?? defaults?.signatureNow ?? context?.now ?? Date.now()
	if (typeof now !== 'number' || !Number.isFinite(now) || now <= 0) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_CONFIG_INVALID: signatureNow must be a positive finite epoch timestamp.`)
	}
	const clockSkewMs = options?.signatureClockSkewMs ?? defaults?.signatureClockSkewMs ?? DEFAULT_SIGNATURE_CLOCK_SKEW_MS
	if (typeof clockSkewMs !== 'number' || !Number.isFinite(clockSkewMs) || clockSkewMs < 0) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_CONFIG_INVALID: signatureClockSkewMs must be a non-negative finite number.`)
	}
	const maxAgeMs = options?.maxSignatureAgeMs ?? defaults?.maxSignatureAgeMs
	if (maxAgeMs !== undefined && (typeof maxAgeMs !== 'number' || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0)) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_CONFIG_INVALID: maxSignatureAgeMs must be a positive finite number.`)
	}

	if (typeof payload.signedAt !== 'number' || !Number.isFinite(payload.signedAt) || payload.signedAt <= 0) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_FRESHNESS_INVALID: Signed envelope is missing a valid signedAt timestamp.`)
	}
	if (typeof payload.sigNonce !== 'string' || payload.sigNonce.trim().length === 0) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_FRESHNESS_INVALID: Signed envelope is missing a valid sigNonce freshness nonce.`)
	}
	if (payload.signedAt > now + clockSkewMs) {
		throw new Error(
			`[${providerLabel}] ERR_SENDER_SIGNATURE_FRESHNESS_INVALID: Envelope signature signedAt (${payload.signedAt}) is in the future beyond allowed clock skew (${clockSkewMs}ms).`
		)
	}
	if (payload.signatureExpiresAt !== undefined) {
		if (
			typeof payload.signatureExpiresAt !== 'number' ||
			!Number.isFinite(payload.signatureExpiresAt) ||
			payload.signatureExpiresAt < payload.signedAt
		) {
			throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_FRESHNESS_INVALID: Envelope signatureExpiresAt is invalid.`)
		}
		if (now > payload.signatureExpiresAt + clockSkewMs) {
			throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_EXPIRED: Envelope sender signature has expired.`)
		}
	}
	if (maxAgeMs !== undefined && now - payload.signedAt > maxAgeMs + clockSkewMs) {
		throw new Error(
			`[${providerLabel}] ERR_SENDER_SIGNATURE_EXPIRED: Envelope sender signature age (${now - payload.signedAt}ms) exceeds maxSignatureAgeMs (${maxAgeMs}ms).`
		)
	}

	// Validate recipient binding
	const envelopeRecipient = typeof payload.recipient === 'string' ? payload.recipient.trim() : ''
	if (!envelopeRecipient) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_RECIPIENT_MISSING: Signed envelope is missing required recipient binding.`)
	}
	const explicitExpectedRecipient = options?.recipientId ?? defaults?.recipientId
	const rawExpectedRecipient = explicitExpectedRecipient ?? context?.recipient
	const expectedRecipient = typeof rawExpectedRecipient === 'string' && rawExpectedRecipient.trim()
		? rawExpectedRecipient.trim()
		: undefined

	if (expectedRecipient && envelopeRecipient !== expectedRecipient) {
		throw new Error(
			`[${providerLabel}] ERR_SENDER_SIGNATURE_RECIPIENT_MISMATCH: Envelope recipient '${envelopeRecipient}' does not match expected recipient '${expectedRecipient}'.`
		)
	}

	const aadBytes = context?.aadBytes !== undefined
		? context.aadBytes
		: aadToBytes(resolveEffectiveAad(options))

	const valid = await CKeyManager.verify(
		buildSignableEnvelope(payload, { aadBytes, recipient: expectedRecipient ?? envelopeRecipient }),
		payload.signature!,
		verifyKey
	)
	if (!valid) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_INVALID: Envelope sender signature verification failed.`)
	}
}

export interface IAsymmetricKeyringConfig {
	providerLabel: string
	algorithmName: 'RSA-OAEP' | 'ECDH'
	keyRoleLabel: string
	noKeyLabel: string
	preferRecipientField?: boolean
	instanceKeys?: Record<string, TKeyProvider | IKeyPair>
	instanceActiveKid?: string
	instanceConfiguredKid?: string
	instancePublicKey?: CryptoKey
	instancePrivateKey?: CryptoKey
	securityDefaults?: IAsymmetricSecurityDefaults
}

/** Validates that a CryptoKey matches the expected asymmetric key type ('public' | 'private') and algorithm. */
export function assertAsymmetricCryptoKey(
	key: CryptoKey,
	expectedType: 'public' | 'private',
	algorithmName: 'RSA-OAEP' | 'ECDH',
	providerLabel: string,
	keyRoleLabel: string
): void {
	if (key && (key.type !== expectedType || (key.algorithm && key.algorithm.name !== algorithmName))) {
		throw new Error(
			`[${providerLabel}] Invalid ${keyRoleLabel}: expected a '${expectedType}' ${algorithmName} CryptoKey, ` +
			`but received a '${key.type}' key with algorithm '${key.algorithm?.name}'.`
		)
	}
}

interface IAsymmetricKeyContainer {
	publicKey?: CryptoKey
	privateKey?: CryptoKey
	recipientPublicKey?: CryptoKey
	recipientPrivateKey?: CryptoKey
	type?: string
	algorithm?: KeyAlgorithm
}

/** Resolves a keypair object, CryptoKey, or lazy provider function into a validated public or private CryptoKey. */
export async function resolveAsymmetricKeyCandidate(
	candidate: unknown,
	expectedType: 'public' | 'private',
	config: Pick<IAsymmetricKeyringConfig, 'providerLabel' | 'algorithmName' | 'keyRoleLabel' | 'preferRecipientField'>
): Promise<CryptoKey | undefined> {
	if (!candidate) return undefined
	const resolved = typeof candidate === 'function' ? await (candidate as () => unknown)() : candidate
	if (!resolved || typeof resolved !== 'object') return undefined
	const resObj = resolved as IAsymmetricKeyContainer

	const extracted: CryptoKey | undefined = expectedType === 'public'
		? (config.preferRecipientField
			? (resObj.recipientPublicKey || resObj.publicKey)
			: (resObj.publicKey || resObj.recipientPublicKey)) || (resObj.type === 'public' ? (resolved as CryptoKey) : undefined)
		: (config.preferRecipientField
			? (resObj.recipientPrivateKey || resObj.privateKey)
			: (resObj.privateKey || resObj.recipientPrivateKey)) || (resObj.type === 'private' ? (resolved as CryptoKey) : undefined)

	if (!extracted) return undefined
	if (extracted.type !== expectedType || (extracted.algorithm && extracted.algorithm.name !== config.algorithmName)) {
		throw new Error(`[${config.providerLabel}] Invalid ${config.keyRoleLabel}: expected a '${expectedType}' ${config.algorithmName} CryptoKey.`)
	}
	return extracted
}

/** Resolves the recipient public key and `kid` from explicit options, keyring, or provider defaults, and verifies key pinning. */
export async function resolveAsymmetricPublicKeyAndKid(
	config: IAsymmetricKeyringConfig,
	options?: IEncryptionContext,
	onBeforePin?: (publicKey: CryptoKey, kid?: string) => void | Promise<void>
): Promise<{ publicKey: CryptoKey; kid?: string }> {
	const effectiveKeys = options?.keys || config.instanceKeys
	const explicitPub = (options?.publicKey as CryptoKey) || (options?.recipientPublicKey as CryptoKey)
	const explicitKid = options?.kid || options?.keyId || options?.activeKid
	const targetKid = explicitKid || config.instanceActiveKid || config.instanceConfiguredKid

	const finalize = async (publicKey: CryptoKey, kid?: string): Promise<{ publicKey: CryptoKey; kid?: string }> => {
		if (onBeforePin) await onBeforePin(publicKey, kid)
		await verifyPinnedRecipientKey(publicKey, kid, options, config.securityDefaults, config.providerLabel)
		return { publicKey, kid }
	}

	if (explicitPub) {
		return finalize(explicitPub, targetKid)
	}

	let candidate: unknown = options?.key
	let resolvedKid: string | undefined = targetKid

	if (!candidate && effectiveKeys) {
		if (targetKid) {
			const matched = lookupKeyringEntry(effectiveKeys, targetKid)
			if (matched) {
				candidate = matched
				resolvedKid = targetKid
			} else if (options?.activeKid || config.instanceActiveKid) {
				throw new Error(`[${config.providerLabel}] Active kid '${targetKid}' not found in keyring keys.`)
			}
		} else {
			const kids = getKeyringKids(effectiveKeys)
			if (kids.length > 0) {
				resolvedKid = kids[0]
				candidate = lookupKeyringEntry(effectiveKeys, kids[0])
			}
		}
	}

	if (candidate) {
		const pub = await resolveAsymmetricKeyCandidate(candidate, 'public', config)
		if (pub) {
			return finalize(pub, resolvedKid)
		}
	}

	if (config.instancePublicKey) {
		return finalize(config.instancePublicKey, resolvedKid)
	}

	throw new Error(`[${config.providerLabel}] No ${config.noKeyLabel} provided for encryption.`)
}

/** Resolves the recipient private key for decryption from envelope `kid`, explicit options, keyring, or provider defaults. */
export async function resolveAsymmetricPrivateKeyForDecrypt(
	config: IAsymmetricKeyringConfig,
	payload: IEncryptedPayload,
	options?: IEncryptionContext
): Promise<CryptoKey> {
	const effectiveKeys = options?.keys || config.instanceKeys
	const effectiveActiveKid = options?.activeKid || config.instanceActiveKid || config.instanceConfiguredKid

	if (payload?.kid && isForbiddenKeyringKid(payload.kid)) {
		throw new Error(`[${config.providerLabel}] Unauthorized key: forbidden or invalid kid '${payload.kid}'.`)
	}

	const optKidMatch = lookupKeyringEntry(options?.keys, payload?.kid)
	const instanceKidMatch = lookupKeyringEntry(config.instanceKeys, payload?.kid)
	const activeKidMatch = lookupKeyringEntry(effectiveKeys, effectiveActiveKid)

	let candidate: unknown
	if (payload?.kid && optKidMatch !== undefined) {
		candidate = optKidMatch
	} else if (options?.privateKey || options?.recipientPrivateKey) {
		candidate = options.privateKey || options.recipientPrivateKey
	} else if (payload?.kid && instanceKidMatch !== undefined) {
		candidate = instanceKidMatch
	} else if (options?.key) {
		candidate = options.key
	} else if (!payload?.kid && effectiveKeys && effectiveActiveKid && activeKidMatch !== undefined) {
		candidate = activeKidMatch
	} else if ((!effectiveKeys || !payload?.kid) && config.instancePrivateKey) {
		candidate = config.instancePrivateKey
	} else if (effectiveKeys && !payload?.kid) {
		const kids = getKeyringKids(effectiveKeys)
		if (kids.length > 0) candidate = lookupKeyringEntry(effectiveKeys, kids[0])
	}

	if (candidate) {
		const priv = await resolveAsymmetricKeyCandidate(candidate, 'private', config)
		if (priv) {
			return priv
		}
	}

	throw new Error(`[${config.providerLabel}] No ${config.noKeyLabel} provided for decryption.`)
}

/** Resolves the recipient public key fingerprint (if available) for inbound asymmetric signature recipient binding verification. */
export async function resolveAsymmetricRecipientFingerprintForDecrypt(
	config: IAsymmetricKeyringConfig,
	payload: IEncryptedPayload,
	options?: IEncryptionContext
): Promise<string | undefined> {
	const effectiveKeys = options?.keys || config.instanceKeys
	const effectiveActiveKid = options?.activeKid || config.instanceActiveKid || config.instanceConfiguredKid

	const resolvedCandidateCache = new Map<() => unknown, Promise<unknown>>()
	const resolveCandidateOnce = async (candidate: unknown): Promise<unknown> => {
		if (typeof candidate !== 'function') return candidate
		const fn = candidate as () => unknown
		let pending = resolvedCandidateCache.get(fn)
		if (!pending) {
			pending = Promise.resolve().then(() => fn())
			resolvedCandidateCache.set(fn, pending)
		}
		return await pending
	}

	const tryExtractPublicKey = async (candidate: unknown): Promise<CryptoKey | undefined> => {
		if (!candidate) return undefined
		const resolved = await resolveCandidateOnce(candidate)
		if (!resolved || typeof resolved !== 'object') return undefined
		const resObj = resolved as IAsymmetricKeyContainer
		const extracted: CryptoKey | undefined = config.preferRecipientField
			? (resObj.recipientPublicKey || resObj.publicKey)
			: (resObj.publicKey || resObj.recipientPublicKey)
		const pub = extracted || (resObj.type === 'public' ? (resolved as CryptoKey) : undefined)
		if (pub && pub.type === 'public' && (!pub.algorithm || pub.algorithm.name === config.algorithmName)) {
			return pub
		}
		return undefined
	}

	const tryDerivePublicFromExtractablePrivateKey = async (candidate: unknown): Promise<CryptoKey | undefined> => {
		if (!candidate) return undefined
		const resolved = await resolveCandidateOnce(candidate)
		if (!resolved || typeof resolved !== 'object') return undefined
		const resObj = resolved as IAsymmetricKeyContainer
		const extracted: CryptoKey | undefined = config.preferRecipientField
			? (resObj.recipientPrivateKey || resObj.privateKey)
			: (resObj.privateKey || resObj.recipientPrivateKey)
		const priv = extracted || (resObj.type === 'private' ? (resolved as CryptoKey) : undefined)
		if (!priv || priv.type !== 'private' || !priv.extractable) return undefined
		if (priv.algorithm && priv.algorithm.name !== config.algorithmName) return undefined
		try {
			const subtle = getSubtleCrypto()
			const jwk = await subtle.exportKey('jwk', priv)
			if (config.algorithmName === 'RSA-OAEP' && jwk.kty === 'RSA' && jwk.n && jwk.e) {
				const hashName = ((priv.algorithm as RsaHashedKeyAlgorithm)?.hash?.name) || 'SHA-256'
				return await subtle.importKey(
					'jwk',
					{ kty: 'RSA', n: jwk.n, e: jwk.e, ext: true, key_ops: ['encrypt'] },
					{ name: 'RSA-OAEP', hash: hashName },
					true,
					['encrypt']
				)
			}
			if (config.algorithmName === 'ECDH' && jwk.kty === 'EC' && jwk.crv && jwk.x && jwk.y) {
				return await subtle.importKey(
					'jwk',
					{ kty: 'EC', crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true, key_ops: [] },
					{ name: 'ECDH', namedCurve: jwk.crv },
					true,
					[]
				)
			}
		} catch {
			return undefined
		}
		return undefined
	}

	const validKid = payload?.kid && !isForbiddenKeyringKid(payload.kid) ? payload.kid : undefined
	const optKidMatch = validKid ? lookupKeyringEntry(options?.keys, validKid) : undefined
	const instanceKidMatch = validKid ? lookupKeyringEntry(config.instanceKeys, validKid) : undefined
	const activeKidMatch = lookupKeyringEntry(effectiveKeys, effectiveActiveKid)

	const candidates: unknown[] = []
	if (validKid && optKidMatch !== undefined) candidates.push(optKidMatch)
	if (options?.publicKey || options?.recipientPublicKey) {
		candidates.push(config.preferRecipientField
			? (options.recipientPublicKey || options.publicKey)
			: (options.publicKey || options.recipientPublicKey))
	}
	if (validKid && instanceKidMatch !== undefined) candidates.push(instanceKidMatch)
	if (options?.key) candidates.push(options.key)
	if (!validKid && effectiveKeys && effectiveActiveKid && activeKidMatch !== undefined) {
		candidates.push(activeKidMatch)
	}
	if ((!effectiveKeys || !validKid) && config.instancePublicKey) {
		candidates.push(config.instancePublicKey)
	}
	if (effectiveKeys && !validKid) {
		const kids = getKeyringKids(effectiveKeys)
		if (kids.length > 0) candidates.push(lookupKeyringEntry(effectiveKeys, kids[0]))
	}

	for (const c of candidates) {
		const pub = await tryExtractPublicKey(c)
		if (pub) return await CKeyManager.getKeyFingerprint(pub)
	}

	const privateCandidates: unknown[] = [
		optKidMatch,
		options?.privateKey || options?.recipientPrivateKey,
		instanceKidMatch,
		options?.key,
		activeKidMatch,
		config.instancePrivateKey
	]
	for (const c of privateCandidates) {
		const pub = await tryDerivePublicFromExtractablePrivateKey(c)
		if (pub) return await CKeyManager.getKeyFingerprint(pub)
	}

	return undefined
}

