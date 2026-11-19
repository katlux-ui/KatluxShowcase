import type {
	IEncryptionContext,
	IFieldEncryptionContext,
	IKeyPair,
	TKeyProvider,
	TEncryptionAlgorithm
} from './types'
import {
	textDecoder,
	escapeAadComponent,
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

/** Deterministically binds record ID, contextual sibling fields, and field name into AAD. */
export function bindFieldAad(data: any, field: string, options?: IEncryptionContext): IEncryptionContext {
	let baseAad = options?.baseAad ? options.baseAad : ''
	if (options?.aad) {
		const raw = typeof options.aad === 'function' ? options.aad(data, field) : options.aad
		if (typeof raw === 'string') {
			baseAad = baseAad ? `${baseAad}|${raw}` : raw
		} else if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
			const decoded = textDecoder.decode(raw)
			baseAad = baseAad ? `${baseAad}|${decoded}` : decoded
		} else if (raw !== undefined && raw !== null) {
			const str = String(raw)
			baseAad = baseAad ? `${baseAad}|${str}` : str
		}
	}

	const recordId = data && typeof data === 'object' && (data.id !== undefined || data._id !== undefined)
		? String(data.id ?? data._id)
		: ''
	const recordPart = recordId ? `|record:${escapeAadComponent(recordId)}` : ''

	let contextPart = ''
	if (options?.aadFields && options.aadFields.length > 0 && data && typeof data === 'object') {
		const sortedFields = [...options.aadFields].sort()
		const parts: string[] = []
		for (const f of sortedFields) {
			const val = data[f]
			let serializedVal = ''
			if (val === null) serializedVal = 'null'
			else if (val !== undefined) serializedVal = typeof val === 'object' ? JSON.stringify(val) : String(val)
			parts.push(`${escapeAadComponent(f)}=${escapeAadComponent(serializedVal)}`)
		}
		contextPart = `|ctx:${parts.join(',')}`
	}

	return {
		...options,
		bindRequestContextAad: false,
		aad: `aad:${baseAad}${recordPart}${contextPart}|field:${escapeAadComponent(field)}`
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
	activeDecryptionKey?: any
}

/** Validates envelope metadata against algorithm whitelists, kids, and strict KDF rules. */
export function validateEnvelopeMetadata(
	payload: any,
	options: IEncryptionContext | undefined,
	cfg: IEnvelopeValidationConfig
): Error | undefined {
	if (!payload || typeof payload !== 'object') return undefined

	if (options?.strict) {
		const expectedAad = Boolean(
			options.aad !== undefined ||
			options.baseAad !== undefined ||
			options.bindRequestContextAad === true ||
			(options.aadFields && options.aadFields.length > 0)
		)
		if (expectedAad && payload.aad === false) {
			return new Error(`[AEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.`)
		}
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

/** Builds legacy request-context AAD string used prior to BUG-015 fix. */
export function buildLegacyRequestContextOptions(
	boundOptions: IEncryptionContext,
	fieldKey: string,
	options: IEncryptionContext
): IEncryptionContext {
	const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
	const escapedFieldKey = escapeAadComponent(fieldKey)
	return {
		...boundOptions,
		aad: `${boundOptions.aad}`.replace(`|field:${escapedFieldKey}`, `${legacyReqPart}|field:${escapedFieldKey}`)
	}
}

