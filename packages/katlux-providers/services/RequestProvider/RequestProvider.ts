import { ECacheStrategy, type IRequestOptions, type IQueuedRequest, type InFlightSubscriber, type InFlightBridge } from '../types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { CApplicationCache } from '../CacheProvider/CApplicationCache'
import { CMemoryCache } from '../CacheProvider/CMemoryCache'
import { RequestQueue } from './RequestQueue'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { createEncryptionProvider } from '../EncryptionProvider/encryptionFactory'
import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../EncryptionProvider/types'
import { $fetch } from 'ofetch'

/**
 * Hashes auth identity to safely isolate cache keys across users on the server without
 * raw credential exposure. Uses Node crypto (SHA-256) when on server to eliminate 32-bit
 * collision risk across concurrent user sessions; falls back to djb2 in browser environments.
 */
function hashIdentity(str: string): string {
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

	// 64-bit cyb53 / dual-seed hash to eliminate 32-bit collision risk across user sessions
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

/**
 * In-memory map of ephemeral cache key discriminators for encryption options without an explicit kid/keyId.
 * Never leaks raw passphrases or fast-hash oracles into persistent storage (localStorage / IndexedDB).
 * Persists for the lifetime of the JavaScript runtime / page session.
 */
const ephemeralKeyDiscriminators = new Map<string, string>()
const ephemeralObjectDiscriminators = new WeakMap<object, string>()
let warnedMissingKid = false

function getEphemeralPassphraseDiscriminator(rawKey: any): string {
	if (rawKey && (typeof rawKey === 'object' || typeof rawKey === 'function')) {
		let id = ephemeralObjectDiscriminators.get(rawKey)
		if (!id) {
			let randomHex = ''
			if (typeof globalThis.crypto?.getRandomValues === 'function') {
				const buf = new Uint8Array(8)
				globalThis.crypto.getRandomValues(buf)
				randomHex = Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
			} else {
				randomHex = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10)
			}
			id = `ephem_${randomHex}`
			ephemeralObjectDiscriminators.set(rawKey, id)
		}
		return id
	}

	let keyLookup = ''
	if (typeof rawKey === 'string') {
		keyLookup = rawKey
	} else if (rawKey instanceof Uint8Array) {
		keyLookup = Array.from(rawKey).join(',')
	} else if (rawKey instanceof ArrayBuffer) {
		keyLookup = Array.from(new Uint8Array(rawKey)).join(',')
	} else {
		keyLookup = String(rawKey ?? '')
	}

	let id = ephemeralKeyDiscriminators.get(keyLookup)
	if (!id) {
		let randomHex = ''
		if (typeof globalThis.crypto?.getRandomValues === 'function') {
			const buf = new Uint8Array(8)
			globalThis.crypto.getRandomValues(buf)
			randomHex = Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
		} else {
			randomHex = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10)
		}
		id = `ephem_${randomHex}`
		ephemeralKeyDiscriminators.set(keyLookup, id)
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

export class RequestProvider {
	private static _activeProvidersWithEncryption: Set<RequestProvider> = new Set()

	static resolveCipherProvider(kid?: string): IEncryptionProvider | undefined {
		const providers = [...this._activeProvidersWithEncryption].reverse()
		if (kid) {
			for (const p of providers) {
				const enc = p.encryption
				if (enc?.enabled) {
					if (enc.kid === kid || enc.keyId === kid || enc.activeKid === kid || (enc.keys && enc.keys[kid])) {
						return p.getCipherProvider(enc)
					}
				}
			}
		}
		for (const p of providers) {
			const enc = p.encryption
			if (enc?.enabled) {
				return p.getCipherProvider(enc)
			}
		}
		return undefined
	}

	/**
	 * Clears ephemeral session key discriminators. Used for testing fresh runtime sessions.
	 */
	static resetEphemeralKeyDiscriminators(): void {
		ephemeralKeyDiscriminators.clear()
		warnedMissingKid = false
		RequestProvider.inFlightBridges.clear()
		RequestProvider._activeProvidersWithEncryption.clear()
	}

	cacheProvider: ACacheProvider | null = null
	cacheStrategy?: ECacheStrategy
	cacheLifetime: number | null = 60 * 60 * 1000
	deduplicate: boolean = true
	cacheKey: string = ""

	/** Registry tags — set via useRequestProvider() or manually */
	tags: string[] = []
	/** If true, non-GET requests are enqueued instead of sent immediately */
	queue: boolean = false

	private static requestQueue: IQueuedRequest[] = []
	private static executing: boolean = false
	private static requestsInFlight: Map<string, Promise<any>> = new Map()
	private static inFlightBridges: Map<string, InFlightBridge> = new Map()
	private static contextResolver?: (options?: IRequestOptions) => any

	public static setContextResolver(resolver: ((options?: IRequestOptions) => any) | undefined): void {
		RequestProvider.contextResolver = resolver
	}

	private lastUrl?: string;
	private lastOptions?: IRequestOptions;
	private dataReceivedCallback?: (data: any, generation?: number, url?: string) => void;

	constructor(provider?: ACacheProvider | ECacheStrategy, lifetime?: number, deduplicate?: boolean) {
		if (provider) this.setCacheProvider(provider)
		if (lifetime) this.setCacheLifetime(lifetime)
		if (deduplicate !== undefined) this.setDeduplicate(deduplicate)
	}

	setCacheProvider(provider?: ACacheProvider | ECacheStrategy): void {
		if (!provider) {
			console.warn("RequestProvider: provider is required")
			return
		}

		if (provider instanceof ACacheProvider) {
			this.cacheProvider = provider
			this.cacheStrategy = undefined
		} else {
			this.cacheStrategy = provider as ECacheStrategy
			const sync = CacheProviderFactory.getProviderSync(provider as ECacheStrategy)
			if (sync) {
				this.cacheProvider = sync
			} else {
				CacheProviderFactory.getProvider(provider as ECacheStrategy).then((p) => {
					if (p) this.cacheProvider = p
				})
			}
		}
	}

	setCacheLifetime(lifetime: number): void {
		this.cacheLifetime = lifetime
	}

	setDeduplicate(deduplicate: boolean): void {
		this.deduplicate = deduplicate
	}

	setQueue(queue: boolean): void {
		this.queue = queue
	}

	encryption?: IProviderEncryptionOptions
	private _cachedCipherProvider?: IEncryptionProvider
	private _lastEncryptionConfig?: IProviderEncryptionOptions
	private _scopedCipherProviders = new WeakMap<IProviderEncryptionOptions, IEncryptionProvider>()

	/**
	 * Configures E2EE payload encryption for outbound mutations and inbound responses.
	 *
	 * Threat Model: Protects sensitive SaaS tenant data against backend/database breaches.
	 * Multi-user sharing is supported by role-based session keys passed dynamically.
	 * Local client endpoint compromise (malware, trojans, keyloggers) is out of scope.
	 */
	private disposeCipherInstance(provider?: IEncryptionProvider): void {
		if (!provider) return
		if (typeof provider.dispose === 'function') {
			try { provider.dispose() } catch {}
		} else if (typeof provider.clearKeys === 'function') {
			try { provider.clearKeys() } catch {}
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this._lastEncryptionConfig && this._lastEncryptionConfig !== encryption) {
			const scopedOld = this._scopedCipherProviders.get(this._lastEncryptionConfig)
			if (scopedOld && scopedOld !== this._cachedCipherProvider) {
				this.disposeCipherInstance(scopedOld)
			}
			this._scopedCipherProviders.delete(this._lastEncryptionConfig)
		}
		if (this._cachedCipherProvider && this._lastEncryptionConfig !== encryption) {
			this.disposeCipherInstance(this._cachedCipherProvider)
		}
		this.encryption = encryption
		this._cachedCipherProvider = undefined
		this._lastEncryptionConfig = undefined
		RequestProvider._activeProvidersWithEncryption.delete(this)
		if (encryption?.enabled) {
			RequestProvider._activeProvidersWithEncryption.add(this)
		}
	}

	clearEncryption(): void {
		if (this.encryption) {
			const scoped = this._scopedCipherProviders.get(this.encryption)
			if (scoped && scoped !== this._cachedCipherProvider) {
				this.disposeCipherInstance(scoped)
			}
			this._scopedCipherProviders.delete(this.encryption)
		}
		if (this._lastEncryptionConfig) {
			const scopedLast = this._scopedCipherProviders.get(this._lastEncryptionConfig)
			if (scopedLast && scopedLast !== this._cachedCipherProvider) {
				this.disposeCipherInstance(scopedLast)
			}
			this._scopedCipherProviders.delete(this._lastEncryptionConfig)
		}
		if (this._cachedCipherProvider) {
			this.disposeCipherInstance(this._cachedCipherProvider)
		}
		this.encryption = undefined
		this._cachedCipherProvider = undefined
		this._lastEncryptionConfig = undefined
		RequestProvider._activeProvidersWithEncryption.delete(this)
	}

	onDataReceived(callback: (data: any, generation?: number, url?: string) => void): void {
		this.dataReceivedCallback = callback;
	}

	private invokeDataReceivedCallback(data: any, generation?: number, url?: string): void {
		if (this.dataReceivedCallback) {
			try {
				this.dataReceivedCallback(data, generation, url);
			} catch (err) {
				console.error('[RequestProvider] dataReceivedCallback threw an error:', err);
			}
		}
	}

	/**
	 * Records request metadata for refresh() and emits onDataReceived unless suppressed by sideChannel.
	 */
	private finalizeResponse(url: string, options: IRequestOptions | undefined, data: any, emitCallback: boolean): void {
		if (options?.sideChannel) return
		this.lastUrl = url
		this.lastOptions = options
		if (emitCallback) {
			this.invokeDataReceivedCallback(data, options?._generation, url)
		}
	}

	hasLastUrl(): boolean {
		return !!this.lastUrl
	}

	async refresh(hardRefresh: boolean = false): Promise<any> {
		if (!this.dataReceivedCallback) {
			return null;
		}

		if (!this.lastUrl) {
			console.warn("[RequestProvider] refresh called before any request was made.");
			return null;
		}

		const options: IRequestOptions = { ...this.lastOptions };
		if (hardRefresh) {
			options.disableCache = true;
		}

		return this.request(this.lastUrl, options);
	}

	private resolveSsrRequestHeaders(fields: string[]): Record<string, string> | null {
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

	private resolveAmbientContext(options?: IRequestOptions): any {
		try {
			if (RequestProvider.contextResolver) {
				const resolved = RequestProvider.contextResolver(options)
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
			const reqHeaders = this.resolveSsrRequestHeaders(['cookie'])
			if (reqHeaders?.cookie || (reqHeaders as any)?.Cookie) {
				return { headers: reqHeaders, isServer: true }
			}
		} catch {}
		return null
	}

	private resolveContext(options?: IRequestOptions): any {
		if (options?.context) {
			const ctx = options.context as any
			const hasExplicitEventOrHeaders = Boolean(
				ctx.event ||
				ctx.ssrContext?.event ||
				ctx.node ||
				ctx.headers
			)
			if (hasExplicitEventOrHeaders) {
				return ctx
			}
			const ambient = this.resolveAmbientContext(options)
			return ambient ? { ...ambient, ...ctx } : ctx
		}
		if (options?.event) return { event: options.event }
		return this.resolveAmbientContext(options)
	}

	private filterAuthCookies(cookieHeader: string): string {
		if (!cookieHeader) return ''
		// Filter out known non-auth analytics/tracking/consent cookies to avoid cache thrashing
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

	private async resolveSsrCookieHeader(event: any, context: any): Promise<string | undefined> {
		if (event) {
			try {
				const { getRequestHeader } = await import('h3')
				const cookieHeader = getRequestHeader(event, 'cookie')
				if (cookieHeader) return cookieHeader
			} catch {
				const cookieHeader = event.node?.req?.headers?.cookie || event.headers?.get?.('cookie')
				if (cookieHeader) return cookieHeader
			}
		}
		const ctxCookie = context?.headers?.cookie || context?.headers?.Cookie || context?.req?.headers?.cookie
		if (ctxCookie) return ctxCookie

		const reqHeaders = this.resolveSsrRequestHeaders(['cookie'])
		const nuxtCookie = reqHeaders?.cookie || (reqHeaders as any)?.Cookie
		if (nuxtCookie) return nuxtCookie

		return undefined
	}

	private getInFlightMap(options?: IRequestOptions): Map<string, Promise<any>> {
		const ctx = this.resolveContext(options)
		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node || !!ctx?.isServer || !!ctx?.ssr || !!ctx?.isServer || !!ctx?.ssr
		if (isServer) {
			const event = ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null)
			if (event) {
				if (!event.context) event.context = {}
				if (!event.context.__katluxRequestsInFlight) {
					event.context.__katluxRequestsInFlight = new Map<string, Promise<any>>()
				}
				return event.context.__katluxRequestsInFlight
			}
			// When on server without event context, isolate in-flight requests per call to prevent cross-user deduplication leaks
			return new Map<string, Promise<any>>()
		}
		return RequestProvider.requestsInFlight
	}

	private getInFlightBridgeMap(options?: IRequestOptions): Map<string, InFlightBridge> {
		const ctx = this.resolveContext(options)
		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node || !!ctx?.isServer || !!ctx?.ssr || !!ctx?.isServer || !!ctx?.ssr
		if (isServer) {
			const event = ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null)
			if (event) {
				if (!event.context) event.context = {}
				if (!event.context.__katluxInFlightBridges) {
					event.context.__katluxInFlightBridges = new Map<string, InFlightBridge>()
				}
				return event.context.__katluxInFlightBridges
			}
			return new Map<string, InFlightBridge>()
		}
		return RequestProvider.inFlightBridges
	}

	getUniqueKey(url: string, options?: IRequestOptions): string {
		const namespace = options?.cacheKey || this.cacheKey
		const { query, body, headers, method } = options || {}

		// Stable stringification: treats undefined as null for consistency
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? null : val)

		// Auth & Tenant Identity extraction
		let authTenantIdentity = ''
		const ctx = this.resolveContext(options)
		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node || !!ctx?.isServer || !!ctx?.ssr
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

			const authCookies = this.filterAuthCookies(cookieHeader as string)

			serverAuthIdentity = authHeader || authCookies || ''
			serverTenantIdentity = tenantHeader || (tenantContext ? String(tenantContext) : '')
			serverUserIdentity = userContext ? (typeof userContext === 'object' ? JSON.stringify(userContext) : String(userContext)) : ''
		} else if (isServer) {
			const fallbackCookie = ctx?.headers?.cookie || ctx?.headers?.Cookie || this.resolveSsrRequestHeaders(['cookie'])?.cookie || ''
			if (fallbackCookie) {
				serverAuthIdentity = this.filterAuthCookies(String(fallbackCookie))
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

		let headersForCache = headers || {}
		if (headers) {
			// Strip authorization, cookie, and sensitive headers on both server and client (Issue 5 & 2)
			headersForCache = {}
			const sensitiveSet = new Set(['authorization', 'cookie', 'set-cookie', 'x-csrf-token', 'x-tenant-id', 'tenant-id', 'x-user-id'])
			for (const [k, v] of Object.entries(headers)) {
				if (!sensitiveSet.has(k.toLowerCase())) {
					headersForCache[k] = v
				}
			}
		}

		const encOptions = options?.encryption || this.encryption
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

	registerRequest<T>(url: string, options?: IRequestOptions): Promise<T> {
		const effectiveOptions: IRequestOptions = { ...options }
		if (!effectiveOptions.encryption && this.encryption) {
			effectiveOptions.encryption = this.encryption
		}

		const method = effectiveOptions.method || 'GET'
		const shouldQueue = effectiveOptions.queue ?? this.queue
		const tags = effectiveOptions.tags || this.tags
		const label = effectiveOptions.label || effectiveOptions.queueLabel

		// If queue mode is enabled and this is a mutation — enqueue instead of sending
		if (shouldQueue && method !== 'GET') {
			const enqueuePromise = (async () => {
				const encOptions = effectiveOptions.encryption
				let effectiveBody = effectiveOptions.body
				const isBinaryOrFormBody = effectiveBody !== undefined && effectiveBody !== null && (
					(typeof FormData !== 'undefined' && (effectiveBody instanceof FormData || Object.prototype.toString.call(effectiveBody) === '[object FormData]')) ||
					(typeof Blob !== 'undefined' && (effectiveBody instanceof Blob || Object.prototype.toString.call(effectiveBody) === '[object Blob]')) ||
					(typeof URLSearchParams !== 'undefined' && (effectiveBody instanceof URLSearchParams || Object.prototype.toString.call(effectiveBody) === '[object URLSearchParams]')) ||
					(typeof ArrayBuffer !== 'undefined' && (effectiveBody instanceof ArrayBuffer || ArrayBuffer.isView(effectiveBody)))
				)
				if (encOptions?.enabled && effectiveBody !== undefined && effectiveBody !== null) {
					RequestProvider._activeProvidersWithEncryption.add(this)
					const cipherProvider = this.getCipherProvider(encOptions)
					const isServer = typeof window === 'undefined'
					const effectiveUrl = this.resolveFullRequestUrl(url, effectiveOptions.query)
					if (isBinaryOrFormBody) {
						if (encOptions.encryptBinary) {
							const serialized = await RequestQueue.serializeBody(effectiveBody)
							const encryptedPayload = await cipherProvider.encrypt(
								serialized,
								this.buildEncryptionContext(encOptions, effectiveUrl, method, isServer)
							)
							const kid = encOptions.kid || encOptions.keyId || encOptions.activeKid
							let resolvedAad: string | undefined
							if (typeof encOptions.aad === 'string') {
								resolvedAad = encOptions.aad
							} else if (encOptions.aad instanceof Uint8Array || encOptions.aad instanceof ArrayBuffer) {
								resolvedAad = new TextDecoder().decode(encOptions.aad)
							} else if (typeof encOptions.aad === 'function') {
								try {
									const res = (encOptions.aad as any)(undefined, '')
									if (typeof res === 'string') resolvedAad = res
								} catch {}
							}
							effectiveBody = {
								__katlux_encrypted_binary_payload: true,
								payload: encryptedPayload,
								...(kid ? { kid } : {}),
								...(encOptions.bindRequestContextAad !== undefined ? { bindRequestContextAad: encOptions.bindRequestContextAad } : {}),
								...(resolvedAad ? { aad: resolvedAad } : {}),
								...(encOptions.algorithm ? { algorithm: encOptions.algorithm } : {})
							}
						}
					} else {
						effectiveBody = await cipherProvider.encrypt(
							effectiveBody,
							this.buildEncryptionContext(encOptions, effectiveUrl, method, isServer)
						)
					}
				}
				const { encryption: _enc, ...sanitizedEffective } = effectiveOptions
				const queuedOptions: IRequestOptions = {
					...sanitizedEffective,
					body: effectiveBody
				}
				return RequestQueue.enqueue({
					url,
					method: method as 'POST' | 'PUT' | 'PATCH' | 'DELETE',
					options: queuedOptions,
					tags,
					label
				})
			})()
			return enqueuePromise as unknown as Promise<T>
		}

		const inFlightMap = this.getInFlightMap(options)
		const bridgeMap = this.getInFlightBridgeMap(options)
		const uniqueKey = this.getUniqueKey(url, options)
		const shouldDeduplicate = (options?.deduplicate ?? this.deduplicate) && method === 'GET'

		if (shouldDeduplicate && inFlightMap.has(uniqueKey)) {
			if (bridgeMap.has(uniqueKey)) {
				const bridge = bridgeMap.get(uniqueKey)!
				if (options?.signal?.aborted) {
					return Promise.reject(new DOMException('The operation was aborted', 'AbortError'))
				}

				return new Promise<T>((resolve, reject) => {
					const subId = ++bridge.nextId
					const subscriber: InFlightSubscriber = {
						id: subId,
						signal: options?.signal,
						resolve: (val) => {
							this.finalizeResponse(url, options, val, true)
							resolve(val)
						},
						reject
					}

					if (options?.signal) {
						const onAbort = () => {
							bridge.subscribers.delete(subId)
							subscriber.cleanup?.()
							if (bridge.subscribers.size === 0) {
								if (bridgeMap.get(uniqueKey) === bridge) {
									inFlightMap.delete(uniqueKey)
									bridgeMap.delete(uniqueKey)
								}
								bridge.controller.abort()
							}
							reject(new DOMException('The operation was aborted', 'AbortError'))
						}
						options.signal.addEventListener('abort', onAbort, { once: true })
						subscriber.cleanup = () => options.signal?.removeEventListener('abort', onAbort)
					}

					bridge.subscribers.set(subId, subscriber)
				})
			}

			// Fallback for mock/injected inFlightMap entries without a bridge
			const inflightPromise = inFlightMap.get(uniqueKey) as Promise<T>
			return inflightPromise.then((result) => {
				this.finalizeResponse(url, options, result, method === 'GET');
				return result;
			}).catch((err) => {
				const ownSignal = options?.signal
				const isAbort = err?.name === 'AbortError' || err?.cause?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
				if (isAbort && (!ownSignal || !ownSignal.aborted)) {
					return this.registerRequest<T>(url, { ...options, deduplicate: false })
				}
				throw err
			})
		}

		if (shouldDeduplicate) {
			if (options?.signal?.aborted) {
				return Promise.reject(new DOMException('The operation was aborted', 'AbortError'))
			}

			const controller = new AbortController()
			const bridge: InFlightBridge = {
				controller,
				subscribers: new Map(),
				nextId: 0
			}
			bridgeMap.set(uniqueKey, bridge)

			const promise = new Promise<T>((resolve, reject) => {
				const subId = ++bridge.nextId
				const leaderSubscriber: InFlightSubscriber = {
					id: subId,
					signal: options?.signal,
					resolve: (val) => {
						resolve(val)
					},
					reject
				}

				if (options?.signal) {
					const onAbort = () => {
						bridge.subscribers.delete(subId)
						leaderSubscriber.cleanup?.()
						if (bridge.subscribers.size === 0) {
							if (bridgeMap.get(uniqueKey) === bridge) {
								inFlightMap.delete(uniqueKey)
								bridgeMap.delete(uniqueKey)
							}
							bridge.controller.abort()
						}
						reject(new DOMException('The operation was aborted', 'AbortError'))
					}
					options.signal.addEventListener('abort', onAbort, { once: true })
					leaderSubscriber.cleanup = () => options.signal?.removeEventListener('abort', onAbort)
				}

				bridge.subscribers.set(subId, leaderSubscriber)

				const requestOptions: IRequestOptions = {
					...options,
					signal: controller.signal
				}

				RequestProvider.requestQueue.push({
					url,
					options: requestOptions,
					instance: this,
					resolve: (val: any) => {
						const subs = Array.from(bridge.subscribers.values())
						bridge.subscribers.clear()
						for (const sub of subs) {
							sub.cleanup?.()
							sub.resolve(val)
						}
					},
					reject: (err: any) => {
						const subs = Array.from(bridge.subscribers.values())
						bridge.subscribers.clear()
						for (const sub of subs) {
							sub.cleanup?.()
							sub.reject(err)
						}
					}
				})
				RequestProvider.executeAll()
			}).finally(() => {
				if (bridgeMap.get(uniqueKey) === bridge) {
					inFlightMap.delete(uniqueKey)
					bridgeMap.delete(uniqueKey)
				}
			})

			inFlightMap.set(uniqueKey, promise)
			return promise
		}

		// When deduplicate: false or non-GET request
		const promise = new Promise<T>((resolve, reject) => {
			RequestProvider.requestQueue.push({
				url,
				options,
				instance: this,
				resolve: resolve as (value: unknown) => void,
				reject: reject as (error: Error) => void
			})
			RequestProvider.executeAll()
		})

		return promise
	}

	static executeAll(): void {
		if (RequestProvider.executing) return
		if (RequestProvider.requestQueue.length === 0) return

		RequestProvider.executing = true
		const queue = [...RequestProvider.requestQueue]
		RequestProvider.requestQueue = []

		queue.forEach((queuedRequest) => {
			queuedRequest.instance.request(queuedRequest.url, queuedRequest.options)
				.then((result) => queuedRequest.resolve?.(result))
				.catch((error) => queuedRequest.reject?.(error instanceof Error ? error : new Error(String(error))))
		})

		Promise.resolve().then(() => {
			RequestProvider.executing = false
			if (RequestProvider.requestQueue.length > 0) {
				RequestProvider.executeAll()
			}
		})
	}

	private isSameOriginUrl(url: string, context?: any): boolean {
		if (!url.startsWith('http://') && !url.startsWith('https://')) {
			return true // relative URLs are always same-origin
		}
		try {
			const targetUrl = new URL(url)
			if (typeof window !== 'undefined' && typeof window.location !== 'undefined') {
				return targetUrl.origin === window.location.origin
			}
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			const host = event?.node?.req?.headers?.host || event?.headers?.get?.('host') || context?.headers?.host || context?.headers?.Host || this.resolveSsrRequestHeaders(['host'])?.host
			if (host) {
				return targetUrl.host === host
			}
		} catch {
			return false
		}
		return false
	}

	private getCipherProvider(encOptions: IProviderEncryptionOptions): IEncryptionProvider {
		if (encOptions === this.encryption && this._cachedCipherProvider) {
			return this._cachedCipherProvider
		}
		let provider = this._scopedCipherProviders.get(encOptions)
		if (!provider) {
			provider = createEncryptionProvider(encOptions)
			this._scopedCipherProviders.set(encOptions, provider)
		}
		if (encOptions === this.encryption) {
			this._cachedCipherProvider = provider
			this._lastEncryptionConfig = encOptions
		}
		return provider
	}

	private isDataEncrypted(provider: IEncryptionProvider, data: any): boolean {
		if (!data || typeof data !== 'object') return false
		if (data.__encrypted === true) return true
		if (typeof provider.isEncrypted === 'function' && provider.isEncrypted(data)) {
			return true
		}
		if (Array.isArray(data)) {
			if (data.length === 0) return false
			const first = data[0]
			return first !== null && typeof first === 'object' && (first.__encrypted === true || (typeof provider.isEncrypted === 'function' && provider.isEncrypted(first)) || this.isDataEncrypted(provider, first))
		}
		if (data.data && typeof data.data === 'object') {
			return this.isDataEncrypted(provider, data.data)
		}
		if (data.items && typeof data.items === 'object') {
			return this.isDataEncrypted(provider, data.items)
		}
		if (data.rows && typeof data.rows === 'object') {
			return this.isDataEncrypted(provider, data.rows)
		}
		for (const key of Object.keys(data)) {
			const val = data[key]
			if (val && typeof val === 'object' && val.__encrypted === true) {
				return true
			}
		}
		return false
	}

	private resolveFullRequestUrl(url: string, query?: any): string {
		return RequestQueue.resolveFullRequestUrl(url, query)
	}

	private buildEncryptionContext(encOptions: IProviderEncryptionOptions, url: string, method: string, isServer: boolean = false): IEncryptionContext {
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
			maxAllowedIterations: encOptions.maxAllowedIterations,
			publicKey: encOptions.publicKey,
			privateKey: encOptions.privateKey,
			recipientPublicKey: encOptions.recipientPublicKey,
			recipientPrivateKey: encOptions.recipientPrivateKey,
			curve: encOptions.curve,
			kdf: encOptions.kdf,
			kdfIterations: encOptions.kdfIterations,
			kdfHash: encOptions.kdfHash,
			kdfSalt: encOptions.kdfSalt,
			info: encOptions.info
		}
	}

	private async decryptPayloadIfNeeded(
		data: any,
		encOptions: IProviderEncryptionOptions | undefined,
		skipDecryption: boolean,
		url: string,
		requestMethod: string,
		isServer: boolean,
		query?: any
	): Promise<any> {
		if (!encOptions?.enabled || data === undefined || data === null) {
			return data
		}
		const decryptOnSSR = encOptions.decryptOnSSR ?? false
		if (isServer && !decryptOnSSR) {
			// Do not decrypt on server SSR to prevent plaintext exposure in server memory & payloads
			return data
		}
		const cipherProvider = this.getCipherProvider(encOptions)
		let result = data

		const effectiveUrl = this.resolveFullRequestUrl(url, query)

		// 1. Unwrap outer cache-at-rest or transport envelope if present
		const isEnvelope = Boolean(
			result &&
			typeof result === 'object' &&
			(result.__encrypted === true || (typeof cipherProvider.isEncrypted === 'function' && cipherProvider.isEncrypted(result)))
		)

		if (isEnvelope) {
			result = await cipherProvider.decrypt(
				result,
				this.buildEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
			)
		}

		// 2. If skipDecryption is requested, stop here (returns HTTP response body with inner field ciphertexts intact)
		if (skipDecryption) {
			return result
		}

		// 3. Otherwise, unwrap inner field-level encryption or nested envelopes if configured/present
		if (
			result &&
			typeof result === 'object' &&
			(this.isDataEncrypted(cipherProvider, result) || (encOptions.fields && encOptions.fields.length > 0))
		) {
			result = await cipherProvider.decrypt(
				result,
				this.buildEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
			)
		}

		return result
	}

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, query, body, headers, method } = options || {}
		const uniqueKey = this.getUniqueKey(url, options)

		// Get context if possible (environment agnostic)
		const context = this.resolveContext(options)
		let serverHeaders: Record<string, string> = {}

		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!context?.event || !!context?.ssrContext || !!context?.node || !!context?.isServer || !!context?.ssr
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isSameOrigin = this.isSameOriginUrl(url, context)

		// Forward incoming visitor cookie ONLY if the target URL is same-origin / relative
		if (isServer && isSameOrigin) {
			const cookieHeader = await this.resolveSsrCookieHeader(event, context)
			if (cookieHeader) {
				serverHeaders = { cookie: cookieHeader }
			}
		}

		// Developer warning if running on server without request event and Cookie headers cannot be forwarded
		const hasExplicitCookie = Boolean((headers as any)?.cookie || (headers as any)?.Cookie)
		const hasResolvedCookie = Boolean(serverHeaders.cookie)
		if (isServer && !event && isSameOrigin && !hasExplicitCookie && !hasResolvedCookie) {
			if (typeof console !== 'undefined' && console.warn) {
				console.warn(`[RequestProvider] SSR request to '${url}' executed without request event context; Cookie headers cannot be forwarded. Pass context with event or configure RequestProvider.setContextResolver().`)
			}
		}

		const provider = cacheStrategy
			? await CacheProviderFactory.getProvider(cacheStrategy)
			: (this.cacheProvider || (this.cacheStrategy ? await CacheProviderFactory.getProvider(this.cacheStrategy) : null))
		const cacheLifetime = lifetime !== undefined ? lifetime : this.cacheLifetime

		// Use 'GET' as default if method is undefined
		const requestMethod = method || 'GET'
		const isGetRequest = requestMethod === 'GET'

		const effectiveHeaders = { ...serverHeaders, ...headers }
		const hasCookieOrAuth = !!(serverHeaders as any).cookie ||
			!!(headers as any)?.cookie ||
			!!(headers as any)?.Cookie ||
			!!(headers as any)?.authorization ||
			!!(headers as any)?.Authorization

		const isAppCache = provider instanceof CApplicationCache ||
			provider?.constructor?.name === 'CApplicationCache' ||
			cacheStrategy === ECacheStrategy.Application

		const isServerMemoryCache = (typeof window === 'undefined') && (
			provider instanceof CMemoryCache ||
			provider?.constructor?.name === 'CMemoryCache' ||
			cacheStrategy === ECacheStrategy.Memory
		)

		const encOptions = options?.encryption || this.encryption
		const skipDecryption = options?.skipDecryption ?? encOptions?.lazy ?? false
		const hasExplicitTenantKeyId = Boolean(encOptions?.keyId || encOptions?.kid || (encOptions as any)?.activeKid)

		// When running on the server without a resolved request context (!event) and without an explicit
		// per-tenant encryption key ID, bypass shared server-side cache reads/writes to prevent cross-tenant data leaks.
		const isUncontextualizedServer = isServer && !event && !hasExplicitTenantKeyId

		// 1. Check Cache (Only for GET requests and if NOT disabled; skip shared CApplicationCache / server CMemoryCache if request contains user cookie/auth, or if uncontextualized server)
		const canReadFromCache = provider && isGetRequest && !options?.disableCache && !isUncontextualizedServer && !((isAppCache || isServerMemoryCache) && hasCookieOrAuth)
		if (canReadFromCache) {
			const cached = await provider.get<T>(uniqueKey, context)
			if (cached !== null && cached !== undefined) {
				const cachedData = await this.decryptPayloadIfNeeded(cached, encOptions, skipDecryption, url, requestMethod, isServer, query)
				this.finalizeResponse(url, options, cachedData, true);
				
				return cachedData
			}
		}

		// Outbound body encryption for mutations
		let effectiveBody = body
		const isBinaryOrFormBody = effectiveBody !== undefined && effectiveBody !== null && (
			(typeof FormData !== 'undefined' && effectiveBody instanceof FormData) ||
			(typeof Blob !== 'undefined' && effectiveBody instanceof Blob) ||
			(typeof URLSearchParams !== 'undefined' && effectiveBody instanceof URLSearchParams) ||
			(typeof ArrayBuffer !== 'undefined' && (effectiveBody instanceof ArrayBuffer || ArrayBuffer.isView(effectiveBody)))
		)
		if (encOptions?.enabled && effectiveBody !== undefined && effectiveBody !== null && !isGetRequest && !isBinaryOrFormBody) {
			const cipherProvider = this.getCipherProvider(encOptions)
			const effectiveUrl = this.resolveFullRequestUrl(url, query)
			effectiveBody = await cipherProvider.encrypt(
				effectiveBody,
				this.buildEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
			)
		}

		// 2. Perform Request
		const fetchOptions: any = {
			method: requestMethod,
			body: effectiveBody,
			headers: effectiveHeaders,
			query: query,
			...(options?.signal ? { signal: options.signal } : {}),
			...(options?.disableCache ? { cache: 'no-store' } : {})
		}

		// Use global $fetch or ofetch fallback
		const fetchFn = (globalThis as any).$fetch || $fetch
		const responseData = await fetchFn(url, fetchOptions)

		// 3. Save to Cache (Only for GET requests; encrypt-before-cache saves the raw encrypted response to cache)
		const canWriteToCache = provider && cacheLifetime && (responseData !== undefined && responseData !== null) && isGetRequest && !isUncontextualizedServer && !((isAppCache || isServerMemoryCache) && hasCookieOrAuth)
		if (canWriteToCache) {
			let dataToCache = responseData
			if (encOptions?.enabled) {
				const cipherProvider = this.getCipherProvider(encOptions)
				// Major 1: Cache-at-rest full envelope: wrap whole payload in ciphertext
				// so unlisted/meta fields are never exposed in plaintext in local storage / IndexedDB
				const isFullEnvelope = dataToCache && typeof dataToCache === 'object' && dataToCache.__encrypted === true
				if (!isFullEnvelope) {
					const effectiveUrl = this.resolveFullRequestUrl(url, query)
					const cacheContext: IEncryptionContext = {
						...this.buildEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer),
						fields: undefined,
						valueEncryption: false
					}
					dataToCache = await cipherProvider.encrypt(dataToCache, cacheContext)
				}
			}
			await provider.set(uniqueKey, dataToCache, cacheLifetime, context)
		}

		let finalData = await this.decryptPayloadIfNeeded(responseData, encOptions, skipDecryption, url, requestMethod, isServer, query)

		if ((finalData === undefined || finalData === null) && canReadFromCache) {
			const cached = await provider.get<T>(uniqueKey, context)
			if (cached !== null && cached !== undefined) {
				finalData = await this.decryptPayloadIfNeeded(cached, encOptions, skipDecryption, url, requestMethod, isServer, query)
			}
		}

		this.finalizeResponse(url, options, finalData, isGetRequest && (finalData !== undefined && finalData !== null));

		const requestTags = options?.tags || this.tags
		// Notify registry after a successful non-GET request
		if (requestTags.length > 0 && requestMethod !== 'GET') {
			try {
				await RequestProviderRegistry.notifyMutation(requestTags)
			} catch (err) {
				console.warn('[RequestProvider] notifyMutation failed:', err)
			}
		}

		return finalData
	}
}

// Automatically bind RequestProvider active cipher resolution to RequestQueue default cipher resolver
RequestQueue.setDefaultCipherResolver((kid?: string) => RequestProvider.resolveCipherProvider(kid))
RequestQueue.onReset(() => {
	RequestProvider.resetEphemeralKeyDiscriminators()
})
