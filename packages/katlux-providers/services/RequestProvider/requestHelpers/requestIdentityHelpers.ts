import { getRequestHeader } from 'h3'
import type { IRequestOptions } from '../../types'
import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../../EncryptionProvider/types'
import { getSafeKeyIdentifier, getLruCacheEntry, setLruCacheEntry } from '../../EncryptionProvider/cryptoUtils'

/**
 * Hashes auth identity to safely isolate cache keys across users on the server without
 * raw credential exposure. Uses Node crypto (SHA-256) when on server to eliminate 32-bit
 * collision risk across concurrent user sessions; falls back to cyb53 in browser environments.
 */
export function hashIdentity(str: string): string {
	if (typeof globalThis.process !== 'undefined' && globalThis.process.versions?.node) {
		try {
			const getBuiltin = (globalThis.process as any).getBuiltinModule
			if (typeof getBuiltin === 'function') {
				const crypto = getBuiltin('node:crypto')
				if (crypto?.createHash) {
					return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)
				}
			}
			const req = typeof require !== 'undefined' ? require : (globalThis as any).__non_webpack_require__
			if (req) {
				const crypto = req('node:crypto')
				if (crypto?.createHash) {
					return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)
				}
			}
		} catch {}
	}

	let h1 = 0xdeadbeef ^ 5381
	let h2 = 0x41c6ce57 ^ 5381
	for (let i = 0; i < str.length; i++) {
		const ch = str.charCodeAt(i)
		h1 = Math.imul(h1 ^ ch, 2654435761)
		h2 = Math.imul(h2 ^ ch, 1597334677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

export const ephemeralKeyDiscriminators = new Map<string, string>()
const ephemeralObjectDiscriminators = new WeakMap<object, string>()
let warnedMissingKid = false

function randomEphemId(): string {
	let randomHex = ''
	if (typeof globalThis.crypto?.getRandomValues === 'function') {
		const buf = new Uint8Array(8)
		globalThis.crypto.getRandomValues(buf)
		randomHex = Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
	} else {
		randomHex = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10)
	}
	return `ephem_${randomHex}`
}

/**
 * Resolves an ephemeral cache-key discriminator for encryption configs missing an explicit `kid`.
 */
export function getEphemeralPassphraseDiscriminator(rawKey: any): string {
	if (rawKey && (typeof rawKey === 'object' || typeof rawKey === 'function')) {
		let id = ephemeralObjectDiscriminators.get(rawKey)
		if (!id) {
			id = randomEphemId()
			ephemeralObjectDiscriminators.set(rawKey, id)
		}
		return id
	}

	const keyLookup = (typeof rawKey === 'string' || rawKey instanceof Uint8Array || rawKey instanceof ArrayBuffer)
		? getSafeKeyIdentifier(rawKey)
		: `p_${String(rawKey ?? '')}`

	let id = getLruCacheEntry(ephemeralKeyDiscriminators, keyLookup)
	if (!id) {
		id = randomEphemId()
		setLruCacheEntry(ephemeralKeyDiscriminators, keyLookup, id)
	}

	if (!warnedMissingKid && typeof console !== 'undefined' && console.warn) {
		warnedMissingKid = true
		console.warn(
			'[Katlux RequestProvider] Encryption is enabled with a raw passphrase or key but without a "kid" or "keyId". ' +
			'An ephemeral in-memory cache discriminator will be used for security (preventing offline passphrase oracle leakage in storage). ' +
			'To enable cross-session persistent cache reuse across page reloads in LocalStorage / IndexedDB, specify an explicit "kid" or "keyId" in your encryption configuration.'
		)
	}

	return id
}

/**
 * Clears ephemeral session key discriminators. Used for fresh runtime test isolation.
 */
export function resetEphemeralDiscriminators(): void {
	ephemeralKeyDiscriminators.clear()
	warnedMissingKid = false
}

/**
 * Strips non-auth analytics/consent cookies before hashing identity for SSR cache isolation.
 */
export function filterAuthCookies(cookieHeader: string): string {
	if (!cookieHeader) return ''
	const nonAuthPrefixes = ['_ga', '_gid', '_gat', '_fbp', '_clck', '_clsk', 'cookieconsent']
	return cookieHeader
		.split(';')
		.map(c => c.trim())
		.filter(c => {
			if (!c) return false
			const name = c.split('=')[0].trim().toLowerCase()
			return !nonAuthPrefixes.some(prefix => name.startsWith(prefix))
		})
		.join('; ')
}

/**
 * Reads SSR request headers via ambient Nuxt `useRequestHeaders` when available.
 */
export function resolveSsrRequestHeaders(fields: string[]): Record<string, string> | null {
	try {
		const getReqHeaders = (globalThis as any).useRequestHeaders
		if (typeof getReqHeaders === 'function') {
			const res = getReqHeaders(fields)
			if (res && typeof res === 'object') {
				return res as Record<string, string>
			}
		}
	} catch {}
	return null
}

/**
 * Resolves ambient SSR event/cookie context from explicit resolvers or framework globals.
 */
export function resolveAmbientContext(
	options?: IRequestOptions,
	contextResolver?: (options?: IRequestOptions) => any
): any {
	try {
		if (contextResolver) {
			const resolved = contextResolver(options)
			if (resolved) return resolved
		}
		const getReqEvent = (globalThis as any).useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) return { event: evt }
		}
		const getNuxtApp = (globalThis as any).useNuxtApp
		if (typeof getNuxtApp === 'function') {
			const app = getNuxtApp()
			if (app?.ssrContext?.event) {
				return { event: app.ssrContext.event }
			}
		}
		const nitroEvent = (globalThis as any).__katlux_event || (globalThis as any).__h3_event
		if (nitroEvent) {
			return { event: nitroEvent }
		}
		const getAlsEvent = (globalThis as any).__katlux_get_event
		if (typeof getAlsEvent === 'function') {
			const alsEvent = getAlsEvent()
			if (alsEvent) return { event: alsEvent }
		}
		const reqHeaders = resolveSsrRequestHeaders(['cookie'])
		if (reqHeaders?.cookie || (reqHeaders as any)?.Cookie) {
			return { headers: reqHeaders, isServer: true }
		}
	} catch {}
	return null
}

/**
 * Merges explicit request context with ambient SSR event/headers when needed.
 */
export function resolveEffectiveContext(
	options?: IRequestOptions,
	contextResolver?: (options?: IRequestOptions) => any
): any {
	if (options?.context) {
		const ctx = options.context as any
		const hasExplicitEventOrHeaders = Boolean(ctx.event || ctx.ssrContext?.event || ctx.node || ctx.headers)
		if (hasExplicitEventOrHeaders) {
			return ctx
		}
		const ambient = resolveAmbientContext(options, contextResolver)
		return ambient ? { ...ambient, ...ctx } : ctx
	}
	if (options?.event) return { event: options.event }
	return resolveAmbientContext(options, contextResolver)
}

/**
 * Determines whether execution is in a server/SSR context.
 */
export function isServerContext(ctx: any): boolean {
	return (typeof window === 'undefined') ||
		(typeof import.meta !== 'undefined' && (import.meta as any).server) ||
		Boolean(ctx?.event || ctx?.ssrContext || ctx?.node || ctx?.isServer || ctx?.ssr)
}

/**
 * Resolves incoming cookie header on SSR from H3 event, context headers, or Nuxt composables.
 */
export async function resolveSsrCookieHeader(event: any, context: any): Promise<string | undefined> {
	if (event) {
		try {
			const cookieHeader = getRequestHeader(event, 'cookie')
			if (cookieHeader) return cookieHeader
		} catch {
			const cookieHeader = event.node?.req?.headers?.cookie || event.headers?.get?.('cookie')
			if (cookieHeader) return cookieHeader
		}
	}
	const ctxCookie = context?.headers?.cookie || context?.headers?.Cookie || context?.req?.headers?.cookie
	if (ctxCookie) return ctxCookie

	const reqHeaders = resolveSsrRequestHeaders(['cookie'])
	const nuxtCookie = reqHeaders?.cookie || (reqHeaders as any)?.Cookie
	if (nuxtCookie) return nuxtCookie

	return undefined
}

/**
 * Checks whether a target URL belongs to the same origin as the browser window or SSR host.
 */
export function isSameOriginUrl(url: string, context?: any): boolean {
	if (!url.startsWith('http://') && !url.startsWith('https://')) {
		return true
	}
	try {
		const targetUrl = new URL(url)
		if (typeof window !== 'undefined' && typeof window.location !== 'undefined') {
			return targetUrl.origin === window.location.origin
		}
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const host = event?.node?.req?.headers?.host ||
			event?.headers?.get?.('host') ||
			context?.headers?.host ||
			context?.headers?.Host ||
			resolveSsrRequestHeaders(['host'])?.host
		if (host) {
			return targetUrl.host === host
		}
	} catch {
		return false
	}
	return false
}

/**
 * Computes a deterministic cache/dedup key incorporating query, body, auth identity, and key ID.
 */
export function computeRequestUniqueKey(
	url: string,
	options: IRequestOptions | undefined,
	defaultCacheKey: string,
	defaultEncryption: IProviderEncryptionOptions | undefined,
	ctx: any
): string {
	const namespace = options?.cacheKey || defaultCacheKey
	const { query, body, headers, method } = options || {}
	const stableStringify = (val: any) => JSON.stringify(val === undefined ? null : val)

	let authTenantIdentity = ''
	const isServer = isServerContext(ctx)
	const event = isServer ? (ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null)) : null

	const optAuth = (headers as any)?.['authorization'] || (headers as any)?.['Authorization'] || ''
	const optCookie = (headers as any)?.['cookie'] || (headers as any)?.['Cookie'] || ''
	const optTenant = (headers as any)?.['x-tenant-id'] || (headers as any)?.['X-Tenant-ID'] || (headers as any)?.['tenant-id'] || (headers as any)?.['x-tenant'] || ''
	const optUser = (headers as any)?.['x-user-id'] || (headers as any)?.['X-User-ID'] || ''

	let serverAuthIdentity = ''
	let serverTenantIdentity = ''
	let serverUserIdentity = ''

	if (isServer && event) {
		const authHeader = (event?.headers?.get ? event.headers.get('authorization') : event?.node?.req?.headers?.['authorization']) || ''
		const cookieHeader = (event?.headers?.get ? event.headers.get('cookie') : event?.node?.req?.headers?.['cookie']) || ''
		const tenantHeader = (event?.headers?.get ? (event.headers.get('x-tenant-id') || event.headers.get('tenant-id')) : (event?.node?.req?.headers?.['x-tenant-id'] || event?.node?.req?.headers?.['tenant-id'])) || ''
		const userContext = event?.context?.user || event?.context?.auth || ctx?.user || ctx?.auth
		const tenantContext = event?.context?.tenant || event?.context?.tenantId || ctx?.tenant || ctx?.tenantId

		serverAuthIdentity = authHeader || filterAuthCookies(cookieHeader as string) || ''
		serverTenantIdentity = tenantHeader || (tenantContext ? String(tenantContext) : '')
		serverUserIdentity = userContext ? (typeof userContext === 'object' ? JSON.stringify(userContext) : String(userContext)) : ''
	} else if (isServer) {
		const fallbackCookie = ctx?.headers?.cookie || ctx?.headers?.Cookie || resolveSsrRequestHeaders(['cookie'])?.cookie || ''
		if (fallbackCookie) {
			serverAuthIdentity = filterAuthCookies(String(fallbackCookie))
		}
	}

	const identityParts = [
		...(isServer ? [optAuth, optCookie, serverAuthIdentity, serverTenantIdentity, serverUserIdentity] : []),
		optTenant,
		optUser
	].filter(Boolean)

	if (identityParts.length > 0) {
		authTenantIdentity = identityParts.join('::')
	}

	let headersForCache: Record<string, any> = headers || {}
	if (headers) {
		headersForCache = {}
		const sensitiveSet = new Set(['authorization', 'cookie', 'set-cookie', 'x-csrf-token', 'x-tenant-id', 'tenant-id', 'x-user-id'])
		for (const [k, v] of Object.entries(headers)) {
			if (!sensitiveSet.has(k.toLowerCase())) {
				headersForCache[k] = v
			}
		}
	}

	const encOptions = options?.encryption || defaultEncryption
	let encDiscriminator = '1'
	if (encOptions) {
		if (encOptions.keyId || encOptions.kid || (encOptions as any).activeKid) {
			encDiscriminator = encOptions.keyId || encOptions.kid || (encOptions as any).activeKid!
		} else if (encOptions.key !== undefined && encOptions.key !== null) {
			encDiscriminator = getEphemeralPassphraseDiscriminator(encOptions.key)
		} else {
			encDiscriminator = getEphemeralPassphraseDiscriminator(encOptions)
		}
	}
	const encSuffix = encOptions?.enabled ? `|enc_${encDiscriminator}` : ''

	if (options?.key) {
		const authSuffix = authTenantIdentity ? `|${hashIdentity(authTenantIdentity)}` : ''
		const fullKey = `${options.key}${encSuffix}${authSuffix}`
		return namespace ? `${namespace}:${fullKey}` : fullKey
	}

	const parts = [
		url,
		stableStringify(query || {}),
		stableStringify(body || null),
		stableStringify(headersForCache),
		method || 'GET'
	]
	if (authTenantIdentity) {
		parts.push(hashIdentity(authTenantIdentity))
	}
	if (encSuffix) {
		parts.push(encSuffix.slice(1))
	}

	const baseKey = parts.join('|')
	return namespace ? `${namespace}:${baseKey}` : baseKey
}

/**
 * Checks recursively whether a value contains encrypted envelopes or fields.
 */
export function isPayloadEncrypted(provider: IEncryptionProvider, data: any): boolean {
	if (!data || typeof data !== 'object') return false
	if (data.__encrypted === true) return true
	if (typeof provider.isEncrypted === 'function' && provider.isEncrypted(data)) {
		return true
	}
	if (Array.isArray(data)) {
		const sampleLimit = Math.min(data.length, 64)
		for (let i = 0; i < sampleLimit; i++) {
			const item = data[i]
			if (item !== null && typeof item === 'object' && isPayloadEncrypted(provider, item)) {
				return true
			}
		}
		if (data.length > sampleLimit) {
			const last = data[data.length - 1]
			if (last !== null && typeof last === 'object' && isPayloadEncrypted(provider, last)) {
				return true
			}
		}
		return false
	}
	if (data.data && typeof data.data === 'object' && isPayloadEncrypted(provider, data.data)) return true
	if (data.items && typeof data.items === 'object' && isPayloadEncrypted(provider, data.items)) return true
	if (data.rows && typeof data.rows === 'object' && isPayloadEncrypted(provider, data.rows)) return true
	for (const key of Object.keys(data)) {
		const val = data[key]
		if (val && typeof val === 'object' && (val.__encrypted === true || (typeof provider.isEncrypted === 'function' && provider.isEncrypted(val)))) {
			return true
		}
	}
	return false
}

/**
 * Builds an `IEncryptionContext` for request encryption/decryption operations.
 */
export function buildRequestEncryptionContext(
	encOptions: IProviderEncryptionOptions,
	url: string,
	method: string,
	isServer: boolean = false
): IEncryptionContext {
	return {
		url,
		method,
		isServer,
		aad: encOptions.aad,
		aadFields: encOptions.aadFields,
		baseAad: encOptions.baseAad,
		bindRequestContextAad: encOptions.bindRequestContextAad,
		strict: encOptions.strict,
		allowedAlgorithms: encOptions.allowedAlgorithms,
		allowedKids: encOptions.allowedKids,
		onDecryptError: encOptions.onDecryptError,
		key: encOptions.key as any,
		kid: encOptions.kid,
		keyId: encOptions.keyId,
		keys: encOptions.keys,
		activeKid: encOptions.activeKid,
		valueEncryption: encOptions.valueEncryption,
		fields: encOptions.fields,
		unencryptedFields: encOptions.unencryptedFields,
		allowInsecureKdf: encOptions.allowInsecureKdf,
		allowUnboundAadFallback: encOptions.allowUnboundAadFallback,
		maxAllowedIterations: encOptions.maxAllowedIterations,
		maxSaltDerivations: encOptions.maxSaltDerivations,
		publicKey: encOptions.publicKey,
		privateKey: encOptions.privateKey,
		recipientPublicKey: encOptions.recipientPublicKey,
		recipientPrivateKey: encOptions.recipientPrivateKey,
		curve: encOptions.curve,
		kdf: encOptions.kdf,
		kdfIterations: encOptions.kdfIterations,
		kdfHash: encOptions.kdfHash,
		kdfSalt: encOptions.kdfSalt,
		info: encOptions.info,
		pinningStore: encOptions.pinningStore,
		pinEntityId: encOptions.pinEntityId,
		pinningOptions: encOptions.pinningOptions,
		senderSigningPrivateKey: encOptions.senderSigningPrivateKey,
		senderVerifyPublicKey: encOptions.senderVerifyPublicKey,
		requireSenderSignature: encOptions.requireSenderSignature
	}
}

/**
 * Returns true for binary/multipart/search-params payloads that cannot be plain JSON-encrypted inline.
 */
export function isBinaryOrFormPayload(body: any, includeObjectToStringCheck: boolean = false): boolean {
	if (body === undefined || body === null) return false
	return (
		(typeof FormData !== 'undefined' && (body instanceof FormData || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object FormData]'))) ||
		(typeof Blob !== 'undefined' && (body instanceof Blob || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object Blob]'))) ||
		(typeof URLSearchParams !== 'undefined' && (body instanceof URLSearchParams || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object URLSearchParams]'))) ||
		(typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body)))
	)
}

