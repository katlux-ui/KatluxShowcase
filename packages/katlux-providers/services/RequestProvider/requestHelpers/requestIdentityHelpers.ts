import { getRequestHeader, type H3Event } from 'h3'
import type { IRequestOptions, TServerRequestEvent } from '../../types'
import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../../EncryptionProvider/types'
import { getSafeKeyIdentifier, getLruCacheEntry, setLruCacheEntry } from '../../EncryptionProvider/cryptoUtils'
import { pickEncryptionContext } from '../../EncryptionProvider/encryptionHelpers'

export interface IRequestHeaderBag {
	get?: (name: string) => string | null | undefined
	cookie?: string
	Cookie?: string
	host?: string
	Host?: string
}

export interface IRequestEventLike {
	headers?: IRequestHeaderBag
	node?: { req?: { headers?: Record<string, string | string[] | undefined> }; res?: unknown }
	req?: { headers?: Record<string, string | string[] | undefined> }
	context?: Record<string, unknown> & {
		user?: unknown
		auth?: unknown
		tenant?: unknown
		tenantId?: unknown
	}
}

export interface IRequestContextLike {
	event?: IRequestEventLike | TServerRequestEvent
	ssrContext?: { event?: IRequestEventLike | TServerRequestEvent; payload?: { data?: Record<string, unknown> } }
	payload?: { data?: Record<string, unknown> }
	node?: { req?: { headers?: Record<string, string | string[] | undefined> }; res?: unknown }
	req?: { headers?: Record<string, string | string[] | undefined> }
	headers?: IRequestHeaderBag
	isServer?: boolean
	ssr?: boolean
	user?: unknown
	auth?: unknown
	tenant?: unknown
	tenantId?: unknown
	[key: string]: unknown
}

interface INodeCryptoLike {
	createHash?: (alg: string) => { update: (str: string) => { digest: (enc: 'hex') => string } }
}

type TAmbientGlobals = typeof globalThis & {
	__non_webpack_require__?: (id: string) => INodeCryptoLike | undefined
	useRequestHeaders?: (fields: string[]) => Record<string, string> | undefined
	useRequestEvent?: () => IRequestEventLike | TServerRequestEvent | undefined
	useNuxtApp?: () => { ssrContext?: { event?: IRequestEventLike | TServerRequestEvent } } | undefined
	__katlux_event?: IRequestEventLike | TServerRequestEvent
	__h3_event?: IRequestEventLike | TServerRequestEvent
	__katlux_get_event?: () => IRequestEventLike | TServerRequestEvent | undefined
}

function asRequestContext(ctx: unknown): IRequestContextLike | null {
	return ctx && typeof ctx === 'object' ? (ctx as IRequestContextLike) : null
}

function asRequestEvent(evt: unknown): IRequestEventLike | null {
	return evt && typeof evt === 'object' ? (evt as IRequestEventLike) : null
}

/**
 * Hashes auth identity to safely isolate cache keys across users on the server without
 * raw credential exposure. Uses Node crypto (SHA-256) when on server to eliminate 32-bit
 * collision risk across concurrent user sessions; falls back to cyb53 in browser environments.
 */
export function hashIdentity(str: string): string {
	if (typeof globalThis.process !== 'undefined' && globalThis.process.versions?.node) {
		try {
			const proc = globalThis.process as NodeJS.Process & { getBuiltinModule?: (id: string) => INodeCryptoLike | undefined }
			const getBuiltin = proc.getBuiltinModule
			if (typeof getBuiltin === 'function') {
				const crypto = getBuiltin('node:crypto')
				if (crypto?.createHash) {
					return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)
				}
			}
			const req = typeof require !== 'undefined' ? require : (globalThis as TAmbientGlobals).__non_webpack_require__
			if (req) {
				const crypto = req('node:crypto') as INodeCryptoLike | undefined
				if (crypto?.createHash) {
					return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)
				}
			}
		} catch { /* fall back to FNV/Murmur hash when node:crypto is unavailable */ }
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
export function getEphemeralPassphraseDiscriminator(rawKey: unknown): string {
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
		const getReqHeaders = (globalThis as TAmbientGlobals).useRequestHeaders
		if (typeof getReqHeaders === 'function') {
			const res = getReqHeaders(fields)
			if (res && typeof res === 'object') {
				return res
			}
		}
	} catch { /* ignore when ambient useRequestHeaders is unavailable */ }
	return null
}

/**
 * Resolves ambient SSR event/cookie context from explicit resolvers or framework globals.
 */
export function resolveAmbientContext(
	options?: IRequestOptions,
	contextResolver?: (options?: IRequestOptions) => unknown
): IRequestContextLike | null {
	const globals = globalThis as TAmbientGlobals
	if (contextResolver) {
		try {
			const resolved = contextResolver(options)
			if (resolved) return asRequestContext(resolved)
		} catch { /* ignore custom contextResolver failure and try fallbacks */ }
	}
	try {
		const getReqEvent = globals.useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) return { event: evt }
		}
	} catch { /* ignore when ambient useRequestEvent is unavailable */ }
	try {
		const getNuxtApp = globals.useNuxtApp
		if (typeof getNuxtApp === 'function') {
			const app = getNuxtApp()
			if (app?.ssrContext?.event) {
				return { event: app.ssrContext.event }
			}
		}
	} catch { /* ignore when ambient useNuxtApp is unavailable */ }
	try {
		const nitroEvent = globals.__katlux_event || globals.__h3_event
		if (nitroEvent) {
			return { event: nitroEvent }
		}
	} catch { /* ignore when global Nitro/H3 event is unavailable */ }
	try {
		const getAlsEvent = globals.__katlux_get_event
		if (typeof getAlsEvent === 'function') {
			const alsEvent = getAlsEvent()
			if (alsEvent) return { event: alsEvent }
		}
	} catch { /* ignore when ALS event getter is unavailable */ }
	try {
		const reqHeaders = resolveSsrRequestHeaders(['cookie'])
		if (reqHeaders?.cookie || reqHeaders?.Cookie) {
			return { headers: reqHeaders, isServer: true }
		}
	} catch { /* ignore when SSR request headers are unavailable */ }
	return null
}

/**
 * Merges explicit request context with ambient SSR event/headers when needed.
 */
export function resolveEffectiveContext(
	options?: IRequestOptions,
	contextResolver?: (options?: IRequestOptions) => unknown
): IRequestContextLike | null {
	if (options?.context) {
		const ctx = options.context as IRequestContextLike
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
export function isServerContext(ctx: unknown): boolean {
	const c = asRequestContext(ctx)
	return (typeof window === 'undefined') ||
		(typeof import.meta !== 'undefined' && Boolean(import.meta.server)) ||
		Boolean(c?.event || c?.ssrContext || c?.node || c?.isServer || c?.ssr)
}

/**
 * Resolves incoming cookie header on SSR from H3 event, context headers, or Nuxt composables.
 */
export async function resolveSsrCookieHeader(event: unknown, context: unknown): Promise<string | undefined> {
	const evt = asRequestEvent(event)
	const ctx = asRequestContext(context)
	if (evt) {
		try {
			const cookieHeader = getRequestHeader(evt as H3Event, 'cookie')
			if (cookieHeader) return cookieHeader
		} catch {
			const cookieHeader = evt.node?.req?.headers?.cookie || evt.headers?.get?.('cookie')
			if (typeof cookieHeader === 'string' && cookieHeader) return cookieHeader
		}
	}
	const ctxCookie = ctx?.headers?.cookie || ctx?.headers?.Cookie || ctx?.req?.headers?.cookie
	if (typeof ctxCookie === 'string' && ctxCookie) return ctxCookie

	const reqHeaders = resolveSsrRequestHeaders(['cookie'])
	const nuxtCookie = reqHeaders?.cookie || reqHeaders?.Cookie
	if (nuxtCookie) return nuxtCookie

	return undefined
}

/**
 * Checks whether a target URL belongs to the same origin as the browser window or SSR host.
 */
export function isSameOriginUrl(url: string, context?: unknown): boolean {
	if (!url.startsWith('http://') && !url.startsWith('https://')) {
		return true
	}
	try {
		const targetUrl = new URL(url)
		if (typeof window !== 'undefined' && typeof window.location !== 'undefined') {
			return targetUrl.origin === window.location.origin
		}
		const ctx = asRequestContext(context)
		const event = asRequestEvent(ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null))
		const host = event?.node?.req?.headers?.host ||
			event?.headers?.get?.('host') ||
			ctx?.headers?.host ||
			ctx?.headers?.Host ||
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
	ctx: unknown
): string {
	const namespace = options?.cacheKey || defaultCacheKey
	const { query, body, headers, method } = options || {}
	const stableStringify = (val: unknown) => JSON.stringify(val === undefined ? null : val)

	let authTenantIdentity = ''
	const isServer = isServerContext(ctx)
	const c = asRequestContext(ctx)
	const event = isServer ? asRequestEvent(c?.event ?? c?.ssrContext?.event ?? (c?.node ? c : null)) : null

	const optAuth = headers?.['authorization'] || headers?.['Authorization'] || ''
	const optCookie = headers?.['cookie'] || headers?.['Cookie'] || ''
	const optTenant = headers?.['x-tenant-id'] || headers?.['X-Tenant-ID'] || headers?.['tenant-id'] || headers?.['x-tenant'] || ''
	const optUser = headers?.['x-user-id'] || headers?.['X-User-ID'] || ''

	let serverAuthIdentity = ''
	let serverTenantIdentity = ''
	let serverUserIdentity = ''

	if (isServer && event) {
		const authHeader = (event.headers?.get ? event.headers.get('authorization') : event.node?.req?.headers?.['authorization']) || ''
		const cookieHeader = (event.headers?.get ? event.headers.get('cookie') : event.node?.req?.headers?.['cookie']) || ''
		const tenantHeader = (event.headers?.get ? (event.headers.get('x-tenant-id') || event.headers.get('tenant-id')) : (event.node?.req?.headers?.['x-tenant-id'] || event.node?.req?.headers?.['tenant-id'])) || ''
		const userContext = event.context?.user || event.context?.auth || c?.user || c?.auth
		const tenantContext = event.context?.tenant || event.context?.tenantId || c?.tenant || c?.tenantId

		serverAuthIdentity = (typeof authHeader === 'string' ? authHeader : '') || filterAuthCookies(String(cookieHeader || '')) || ''
		serverTenantIdentity = (typeof tenantHeader === 'string' ? tenantHeader : '') || (tenantContext ? String(tenantContext) : '')
		serverUserIdentity = userContext ? (typeof userContext === 'object' ? JSON.stringify(userContext) : String(userContext)) : ''
	} else if (isServer) {
		const fallbackCookie = c?.headers?.cookie || c?.headers?.Cookie || resolveSsrRequestHeaders(['cookie'])?.cookie || ''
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

	let headersForCache: Record<string, unknown> = headers || {}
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
		if (encOptions.keyId || encOptions.kid || encOptions.activeKid) {
			encDiscriminator = encOptions.keyId || encOptions.kid || encOptions.activeKid!
		} else if (encOptions.key !== undefined && encOptions.key !== null) {
			encDiscriminator = getEphemeralPassphraseDiscriminator(encOptions.key)
		} else {
			encDiscriminator = getEphemeralPassphraseDiscriminator(encOptions)
		}
	}
	const encSuffix = encOptions?.enabled ? `|enc_${encDiscriminator}` : ''
	const skipDecSuffix = options?.skipDecryption ? '|skipDec' : ''

	if (options?.key) {
		const authSuffix = authTenantIdentity ? `|${hashIdentity(authTenantIdentity)}` : ''
		const fullKey = `${options.key}${encSuffix}${skipDecSuffix}${authSuffix}`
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
	if (skipDecSuffix) {
		parts.push('skipDec')
	}

	const baseKey = parts.join('|')
	return namespace ? `${namespace}:${baseKey}` : baseKey
}

/**
 * Checks recursively whether a value contains encrypted envelopes or fields.
 */
export function isPayloadEncrypted(provider: IEncryptionProvider, data: unknown): boolean {
	if (!data || typeof data !== 'object') return false
	const record = data as Record<string, unknown>
	if (record.__encrypted === true) return true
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
	if (record.data && typeof record.data === 'object' && isPayloadEncrypted(provider, record.data)) return true
	if (record.items && typeof record.items === 'object' && isPayloadEncrypted(provider, record.items)) return true
	if (record.rows && typeof record.rows === 'object' && isPayloadEncrypted(provider, record.rows)) return true
	for (const key of Object.keys(record)) {
		const val = record[key]
		if (val && typeof val === 'object' && ((val as Record<string, unknown>).__encrypted === true || (typeof provider.isEncrypted === 'function' && provider.isEncrypted(val)))) {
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
	return pickEncryptionContext(encOptions, { url, method, isServer })
}

/**
 * Returns true for binary/multipart/search-params payloads that cannot be plain JSON-encrypted inline.
 */
export function isBinaryOrFormPayload(body: unknown, includeObjectToStringCheck: boolean = false): boolean {
	if (body === undefined || body === null) return false
	return (
		(typeof FormData !== 'undefined' && (body instanceof FormData || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object FormData]'))) ||
		(typeof Blob !== 'undefined' && (body instanceof Blob || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object Blob]'))) ||
		(typeof URLSearchParams !== 'undefined' && (body instanceof URLSearchParams || (includeObjectToStringCheck && Object.prototype.toString.call(body) === '[object URLSearchParams]'))) ||
		(typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body)))
	)
}

