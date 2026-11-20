import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	IEncryptionOperationOptions,
	IFieldEncryptionContext,
	IKeyPair,
	IProviderEncryptionOptions,
	TKeyProvider,
	TEncryptionAlgorithm
} from './types'
import { CKeyManager } from './CKeyManager'
import {
	textEncoder,
	textDecoder,
	escapeAadComponent,
	buildCanonicalFieldAad,
	DEFAULT_MAX_ALLOWED_ITERATIONS
} from './cryptoUtils'

const TRANSIENT_TRACKING_PARAMS = new Set([
	'_t', '_', 'timestamp', 'cb', 'nocache', '_ts',
	'gclid', 'gbraid', 'wbraid', '_ga', '_gl',
	'fbclid', 'msclkid', 'twclid', 'yclid',
	'mc_cid', 'mc_eid', 'igshid', 'srsltid'
])

/** Deterministically normalizes a request URL for AAD context binding. */
export function normalizeUrl(rawUrl?: string): string {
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
		const searchParams = new URLSearchParams(queryString)
		const entries: [string, string][] = []
		for (const [key, value] of searchParams.entries()) {
			const lowerKey = key.toLowerCase()
			if (TRANSIENT_TRACKING_PARAMS.has(lowerKey) || lowerKey.startsWith('utm_')) continue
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

/** Resolves effective AAD string/bytes with optional request-context binding. */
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
	if (rawAad) {
		if (options.bindRequestContextAad === true && hasReqContext) {
			const m = (options.method || 'POST').toUpperCase()
			const u = normalizeUrl(options.url)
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
		const u = normalizeUrl(options.url)
		return `req:${m}:${u}`
	}

	return undefined
}

/** Deterministically binds record ID, contextual sibling fields, request context, and field name into AAD. */
export function bindFieldAad(data: any, field: string, options?: IEncryptionContext): IEncryptionContext {
	let explicitAad: string | undefined
	if (options?.aad) {
		const raw = typeof options.aad === 'function' ? options.aad(data, field) : options.aad
		if (typeof raw === 'string') {
			explicitAad = raw
		} else if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
			explicitAad = textDecoder.decode(raw)
		} else if (raw !== undefined && raw !== null) {
			explicitAad = String(raw)
		}
	}

	let reqPart = ''
	if (options?.bindRequestContextAad === true && (options?.url || options?.method)) {
		const m = (options.method || 'POST').toUpperCase()
		const u = normalizeUrl(options.url)
		reqPart = `|req:${m}:${u}`
	}

	return {
		...options,
		aad: buildCanonicalFieldAad({
			data,
			field,
			baseAad: options?.baseAad,
			explicitAad,
			aadFields: options?.aadFields,
			reqPart
		})
	}
}

/** Builds bound AAD options for single-scalar `encryptField`/`decryptField` calls. */
export function buildSingleFieldContextOptions(context?: IFieldEncryptionContext): IEncryptionContext {
	const field = context?.fieldName || 'field'
	const dummyData: any = {}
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
			if ((context as any)?.record) {
				Object.assign(dummyData, (context as any).record)
			}
		}
	}

	return bindFieldAad(dummyData, field, boundOptions)
}

function isAsyncThenable(val: any): boolean {
	return Boolean(val && (typeof val === 'object' || typeof val === 'function') && typeof val.then === 'function')
}

function isRawOrKeypairObject(key: any): boolean {
	if (!key) return false
	if (typeof CryptoKey !== 'undefined' && key instanceof CryptoKey) return true
	if (key instanceof ArrayBuffer && (key.byteLength === 32 || key.byteLength === 64)) return true
	if (ArrayBuffer.isView(key) && (key.byteLength === 32 || key.byteLength === 64)) return true
	if (typeof key === 'object') {
		if ('algorithm' in key || key.type === 'secret' || key.type === 'public' || key.type === 'private') return true
		if ('encKey' in key || 'macKey' in key) {
			const hasEnc = 'encKey' in key && key.encKey !== undefined
			const hasMac = 'macKey' in key && key.macKey !== undefined
			return Boolean(
				(hasEnc || hasMac) &&
				(!hasEnc || isRawKeyOrCryptoKey(key.encKey)) &&
				(!hasMac || isRawKeyOrCryptoKey(key.macKey))
			)
		}
		if ('privateKey' in key || 'publicKey' in key) {
			return isRawKeyOrCryptoKey(key.privateKey || key.publicKey)
		}
	}
	return false
}

function classifyKeyEntropy(key: any): 'raw' | 'async' | 'other' {
	if (!key) return 'other'
	if (isRawOrKeypairObject(key)) return 'raw'
	if (typeof key === 'function') {
		try {
			const evaluated = key()
			if (isAsyncThenable(evaluated)) {
				evaluated.catch?.(() => {})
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
export function isRawKeyOrCryptoKey(key: any): boolean {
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
	activeDecryptionKey?: any
}

/** Validates envelope metadata against algorithm whitelists, kids, AAD requirements, and strict KDF rules. */
export function validateEnvelopeMetadata(
	payload: any,
	options: IEncryptionContext | undefined,
	cfg: IEnvelopeValidationConfig
): Error | undefined {
	if (!payload || typeof payload !== 'object') return undefined

	const expectedAad = Boolean(
		options?.aad !== undefined ||
		options?.baseAad !== undefined ||
		options?.bindRequestContextAad === true ||
		(options?.aadFields && options.aadFields.length > 0)
	)
	const allowUnboundFallback = !options?.strict && Boolean(options?.allowUnboundAadFallback ?? cfg.allowUnboundAadFallback)
	if (expectedAad && payload.aad === false && !allowUnboundFallback) {
		const code = options?.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
		return new Error(`[AEncryptionProvider] ${code}: Envelope explicitly specifies aad=false but AAD is required.`)
	}

	const allowedAlgorithms = options?.allowedAlgorithms ?? cfg.allowedAlgorithms ?? (options?.strict ? cfg.defaultAllowedAlgorithms : undefined)
	if (allowedAlgorithms && allowedAlgorithms.length > 0) {
		const alg = payload.alg
		if (!alg || !allowedAlgorithms.includes(alg)) {
			return new Error(`[AEncryptionProvider] Algorithm mismatch: algorithm '${alg || 'unknown'}' is not in allowedAlgorithms.`)
		}
	}

	const effectiveKeys = options?.keys || cfg.keys
	const effectiveAllowedKids = options?.allowedKids || cfg.allowedKids
	const allowedKids = effectiveAllowedKids ?? (effectiveKeys ? Object.keys(effectiveKeys) : undefined)
	if (allowedKids && allowedKids.length > 0) {
		if (payload.kid && !allowedKids.includes(payload.kid)) {
			return new Error(`[AEncryptionProvider] Unauthorized key: kid '${payload.kid}' is not in allowedKids.`)
		}
		if (options?.strict && !payload.kid) {
			return new Error(`[AEncryptionProvider] Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode.`)
		}
	}

	const maxAllowedIterations = options?.maxAllowedIterations ?? cfg.maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
	if (typeof payload.iter === 'number' && payload.iter > maxAllowedIterations) {
		return new Error(`[AEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: Envelope specifies ${payload.iter} iterations, exceeding the maximum allowed ceiling of ${maxAllowedIterations}.`)
	}

	if (options?.strict && !options?.allowInsecureKdf && !cfg.allowInsecureKdf) {
		const isAsymmetric = Boolean(
			payload.wrappedKey ||
			payload.epk ||
			(typeof payload.alg === 'string' && (payload.alg.startsWith('RSA') || payload.alg.startsWith('ECDH')))
		)
		if (!isAsymmetric) {
			const kdf = payload.kdf ? String(payload.kdf).toLowerCase() : undefined
			if (kdf === 'none') {
				return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
			}
			if (!kdf) {
				const keyKind = classifyKeyEntropy(cfg.activeDecryptionKey)
				// Async TKeyProvider functions cannot be inspected synchronously; KDF checks run after resolveRawKey.
				if (keyKind === 'other') {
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
	record: any,
	field: string,
	value: any,
	index: number | undefined,
	options?: IEncryptionContext
): any {
	if (record && typeof record === 'object' && record !== value) {
		record.__decryptErrors = {
			...(record.__decryptErrors || {}),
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
export function clonePreservingProto<T extends Record<string, any>>(item: T): T {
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
		const aadBytes = typeof aad === 'string'
			? textEncoder.encode(aad)
			: (aad instanceof Uint8Array ? aad : new Uint8Array(aad))
		if (aadBytes.byteLength > 0) {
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
	| 'pinningOptions'
	| 'senderSigningPrivateKey'
	| 'senderVerifyPublicKey'
	| 'requireSenderSignature'
>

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
	'pinningOptions',
	'senderSigningPrivateKey',
	'senderVerifyPublicKey',
	'requireSenderSignature'
])

/**
 * Exhaustive tuple of runtime operation keys forwarded from
 * `IProviderEncryptionOptions` into `IEncryptionContext`.
 */
export const ENCRYPTION_CONTEXT_KEYS = assertExhaustiveKeys<IEncryptionOperationOptions>()([
	...PROVIDER_CONSTRUCTOR_OPTION_KEYS,
	'key',
	'bindRequestContextAad',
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

function buildSignableEnvelope(payload: IEncryptedPayload): Record<string, any> {
	const signable: Record<string, any> = {
		__encrypted: payload.__encrypted,
		ciphertext: payload.ciphertext,
		alg: payload.alg
	}
	const optionalKeys: (keyof IEncryptedPayload)[] = [
		'iv', 'salt', 'kdf', 'iter', 'tag', 'wrappedKey', 'sharedKey', 'epk', 'kid', 'aad'
	]
	for (const k of optionalKeys) {
		if (payload[k] !== undefined) {
			signable[k] = payload[k]
		}
	}
	return signable
}

/** Executes TOFU key pinning verification via CKeyManager.verifyAndPinKey when a pinningStore is configured. */
export async function verifyPinnedRecipientKey(
	publicKey: CryptoKey,
	kid: string | undefined,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults
): Promise<void> {
	const store = options?.pinningStore ?? options?.pinningOptions?.store ?? defaults?.pinningStore ?? defaults?.pinningOptions?.store
	if (!store) return

	const entityId = options?.pinEntityId || defaults?.pinEntityId || kid || 'default'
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

/** Signs an outbound RSA/ECDH envelope with ECDSA when senderSigningPrivateKey is configured. */
export async function signAsymmetricEnvelope(
	envelope: IEncryptedPayload,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults
): Promise<IEncryptedPayload> {
	const signingKey = options?.senderSigningPrivateKey ?? defaults?.senderSigningPrivateKey
	if (!signingKey) return envelope

	const signature = await CKeyManager.sign(buildSignableEnvelope(envelope), signingKey)
	return { ...envelope, signature }
}

/** Verifies an inbound RSA/ECDH envelope's optional or required ECDSA sender signature. */
export async function verifyAsymmetricEnvelopeSignature(
	providerLabel: string,
	payload: IEncryptedPayload,
	options?: IEncryptionContext,
	defaults?: IAsymmetricSecurityDefaults
): Promise<void> {
	const verifyKey = options?.senderVerifyPublicKey ?? defaults?.senderVerifyPublicKey
	const requireSig = options?.requireSenderSignature ?? defaults?.requireSenderSignature ?? false

	if (requireSig && !payload.signature) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_MISSING: Envelope is missing required sender signature.`)
	}

	if (!payload.signature) return

	if (!verifyKey) {
		if (requireSig) {
			throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_KEY_MISSING: senderVerifyPublicKey is required to verify envelope signature.`)
		}
		return
	}

	const valid = await CKeyManager.verify(buildSignableEnvelope(payload), payload.signature, verifyKey)
	if (!valid) {
		throw new Error(`[${providerLabel}] ERR_SENDER_SIGNATURE_INVALID: Envelope sender signature verification failed.`)
	}
}

