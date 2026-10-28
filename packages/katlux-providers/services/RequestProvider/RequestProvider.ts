import { ECacheStrategy, type IRequestOptions } from '../types'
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

interface IQueuedRequest {
	url: string
	options?: IRequestOptions
	instance: RequestProvider
	context?: any
	resolve?: (value: unknown) => void
	reject?: (error: Error) => void
}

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
let warnedMissingKid = false

function getEphemeralPassphraseDiscriminator(rawKey: any): string {
	let keyLookup = ''
	if (typeof rawKey === 'string') {
		keyLookup = rawKey
	} else if (rawKey instanceof Uint8Array) {
		keyLookup = Array.from(rawKey).join(',')
	} else if (rawKey instanceof ArrayBuffer) {
		keyLookup = Array.from(new Uint8Array(rawKey)).join(',')
	} else if (rawKey && typeof rawKey === 'object') {
		try {
			keyLookup = JSON.stringify(rawKey)
		} catch {
			keyLookup = String(rawKey)
		}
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
	/**
	 * Clears ephemeral session key discriminators. Used for testing fresh runtime sessions.
	 */
	static resetEphemeralKeyDiscriminators(): void {
		ephemeralKeyDiscriminators.clear()
		warnedMissingKid = false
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

	private lastUrl?: string;
	private lastOptions?: IRequestOptions;
	private dataReceivedCallback?: (data: any, generation?: number) => void;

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
	}

	onDataReceived(callback: (data: any, generation?: number) => void): void {
		this.dataReceivedCallback = callback;
	}

	private invokeDataReceivedCallback(data: any, generation?: number): void {
		if (this.dataReceivedCallback) {
			try {
				this.dataReceivedCallback(data, generation);
			} catch (err) {
				console.error('[RequestProvider] dataReceivedCallback threw an error:', err);
			}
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

	private resolveContext(options?: IRequestOptions): any {
		if (options?.context) return options.context
		try {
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
		} catch {}
		return null
	}

	private getInFlightMap(options?: IRequestOptions): Map<string, Promise<any>> {
		const ctx = this.resolveContext(options)
		const isServer = (typeof import.meta !== 'undefined' && import.meta.server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node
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

	getUniqueKey(url: string, options?: IRequestOptions): string {
		const namespace = options?.cacheKey || this.cacheKey
		const { query, body, headers, method } = options || {}

		// Stable stringification: treats undefined as null for consistency
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? null : val)

		// On server, include SSR event auth token/session in key to isolate cache/dedup across users without thrashing on non-auth cookies
		let serverAuthIdentity = ''
		const ctx = this.resolveContext(options)
		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!ctx?.event || !!ctx?.ssrContext || !!ctx?.node
		if (isServer) {
			const event = ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null)
			const authHeader = (event?.headers?.get ? event.headers.get('authorization') : event?.node?.req?.headers?.['authorization']) || ''
			const cookieHeader = (event?.headers?.get ? event.headers.get('cookie') : event?.node?.req?.headers?.['cookie']) || ''

			// Filter out known non-auth analytics/tracking/consent cookies to avoid cache thrashing
			const nonAuthPrefixes = ['_ga', '_gid', '_gat', '_fbp', '_clck', '_clsk', 'cookieconsent']
			let authCookies = ''
			if (cookieHeader) {
				authCookies = (cookieHeader as string)
					.split(';')
					.map(c => c.trim())
					.filter(c => {
						const name = c.split('=')[0].trim().toLowerCase()
						return !nonAuthPrefixes.some(prefix => name.startsWith(prefix))
					})
					.join('; ')
			}

			serverAuthIdentity = authHeader || authCookies || ''
		}

		let headersForCache = headers || {}
		if (headers) {
			// Strip authorization, cookie, and sensitive headers on both server and client (Issue 5 & 2)
			headersForCache = {}
			const sensitiveSet = new Set(['authorization', 'cookie', 'set-cookie', 'x-csrf-token'])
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
			}
		}
		const encSuffix = encOptions?.enabled ? `|enc_${encDiscriminator}` : ''

		if (options?.key) {
			const authSuffix = serverAuthIdentity ? `|${hashIdentity(serverAuthIdentity)}` : ''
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
		if (serverAuthIdentity) {
			parts.push(hashIdentity(serverAuthIdentity))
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
					(typeof FormData !== 'undefined' && effectiveBody instanceof FormData) ||
					(typeof Blob !== 'undefined' && effectiveBody instanceof Blob) ||
					(typeof URLSearchParams !== 'undefined' && effectiveBody instanceof URLSearchParams) ||
					(typeof ArrayBuffer !== 'undefined' && (effectiveBody instanceof ArrayBuffer || ArrayBuffer.isView(effectiveBody)))
				)
				if (encOptions?.enabled && effectiveBody !== undefined && effectiveBody !== null && !isBinaryOrFormBody) {
					const cipherProvider = this.getCipherProvider(encOptions)
					const isServer = typeof window === 'undefined'
					const effectiveUrl = this.resolveFullRequestUrl(url, effectiveOptions.query)
					effectiveBody = await cipherProvider.encrypt(
						effectiveBody,
						this.buildEncryptionContext(encOptions, effectiveUrl, method, isServer)
					)
				}
				const queuedOptions: IRequestOptions = {
					...effectiveOptions,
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
		const uniqueKey = this.getUniqueKey(url, options)
		const shouldDeduplicate = (options?.deduplicate ?? this.deduplicate) && method === 'GET'

		if (shouldDeduplicate && inFlightMap.has(uniqueKey)) {
			const inflightPromise = inFlightMap.get(uniqueKey) as Promise<T>
			return inflightPromise.then((result) => {
				this.lastUrl = url;
				this.lastOptions = options;
				if (method === 'GET') {
					this.invokeDataReceivedCallback(result, options?._generation);
				}
				return result;
			}).catch((err) => {
				const ownSignal = options?.signal
				const isAbort = err?.name === 'AbortError' || err?.cause?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
				if (isAbort && (!ownSignal || !ownSignal.aborted)) {
					// The in-flight request was aborted by another caller, but this caller was NOT aborted.
					// Perform an independent request so this caller still gets its data.
					return this.registerRequest<T>(url, { ...options, deduplicate: false })
				}
				throw err
			})
		}

		// Context is optional here, we'll try to get it during execution if needed
		const promise = new Promise<T>((resolve, reject) => {
			RequestProvider.requestQueue.push({
				url,
				options,
				instance: this,
				resolve: resolve as (value: unknown) => void,
				reject: reject as (error: Error) => void
			})
			RequestProvider.executeAll()
		}).finally(() => {
			if (shouldDeduplicate) {
				inFlightMap.delete(uniqueKey)
			}
		})

		if (shouldDeduplicate) {
			inFlightMap.set(uniqueKey, promise)
		}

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
			const host = event?.node?.req?.headers?.host || event?.headers?.get?.('host')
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
		if (!query) return url
		if (typeof query === 'string') {
			const separator = url.includes('?') ? '&' : '?'
			return `${url}${separator}${query}`
		}
		if (typeof query === 'object') {
			const searchParams = new URLSearchParams()
			for (const [k, v] of Object.entries(query)) {
				if (v !== undefined && v !== null) {
					if (Array.isArray(v)) {
						for (const item of v) {
							searchParams.append(k, String(item))
						}
					} else {
						searchParams.append(k, String(v))
					}
				}
			}
			const qStr = searchParams.toString()
			if (qStr) {
				const separator = url.includes('?') ? '&' : '?'
				return `${url}${separator}${qStr}`
			}
		}
		return url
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

		// 1. Unwrap outer cache-at-rest or transport envelope if present
		const isEnvelope = Boolean(
			result &&
			typeof result === 'object' &&
			(result.__encrypted === true || (typeof cipherProvider.isEncrypted === 'function' && cipherProvider.isEncrypted(result)))
		)

		if (isEnvelope) {
			const effectiveUrl = this.resolveFullRequestUrl(url, query)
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
		if (result && typeof result === 'object' && (this.isDataEncrypted(cipherProvider, result) || (encOptions.fields && encOptions.fields.length > 0))) {
			result = await cipherProvider.decrypt(
				result,
				this.buildEncryptionContext(encOptions, url, requestMethod, isServer)
			)
		}

		return result
	}

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, query, body, headers, method } = options || {}
		const uniqueKey = this.getUniqueKey(url, options)

		// Get context if possible (environment agnostic)
		const context = this.resolveContext(options)
		let serverHeaders = {}

		const isServer = (typeof window === 'undefined') || (typeof import.meta !== 'undefined' && (import.meta as any).server) || !!context?.event || !!context?.ssrContext || !!context?.node
		// Forward incoming visitor cookie ONLY if the target URL is same-origin / relative
		if (context && isServer && this.isSameOriginUrl(url, context)) {
			// Use h3's getRequestHeader — works on Node, Cloudflare Workers, Bun, Deno
			const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
			if (event) {
				try {
					const { getRequestHeader } = await import('h3')
					const cookieHeader = getRequestHeader(event, 'cookie')
					if (cookieHeader) {
						serverHeaders = { cookie: cookieHeader }
					}
				} catch {
					const cookieHeader = event.node?.req?.headers?.cookie || event.headers?.get?.('cookie')
					if (cookieHeader) {
						serverHeaders = { cookie: cookieHeader }
					}
				}
			}
		}

		const provider = cacheStrategy
			? await CacheProviderFactory.getProvider(cacheStrategy)
			: (this.cacheProvider || (this.cacheStrategy ? await CacheProviderFactory.getProvider(this.cacheStrategy) : null))
		const cacheLifetime = lifetime !== undefined ? lifetime : this.cacheLifetime

		// Use 'GET' as default if method is undefined
		const requestMethod = method || 'GET'
		const isGetRequest = requestMethod === 'GET'

		const effectiveHeaders = { ...headers, ...serverHeaders }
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

		// 1. Check Cache (Only for GET requests and if NOT disabled; skip shared CApplicationCache / server CMemoryCache if request contains user cookie/auth)
		const canReadFromCache = provider && isGetRequest && !options?.disableCache && !((isAppCache || isServerMemoryCache) && hasCookieOrAuth)
		if (canReadFromCache) {
			const cached = await provider.get<T>(uniqueKey, context)
			if (cached !== null && cached !== undefined) {
				const cachedData = await this.decryptPayloadIfNeeded(cached, encOptions, skipDecryption, url, requestMethod, isServer, query)
				this.lastUrl = url;
				this.lastOptions = options;
				
				this.invokeDataReceivedCallback(cachedData, options?._generation);
				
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
		const canWriteToCache = provider && cacheLifetime && (responseData !== undefined && responseData !== null) && isGetRequest && !((isAppCache || isServerMemoryCache) && hasCookieOrAuth)
		if (canWriteToCache) {
			let dataToCache = responseData
			if (encOptions?.enabled) {
				const cipherProvider = this.getCipherProvider(encOptions)
				// Major 1: Cache-at-rest full envelope: wrap whole payload in ciphertext
				// so unlisted/meta fields are never exposed in plaintext in local storage / IndexedDB
				const isFullEnvelope = dataToCache && typeof dataToCache === 'object' && dataToCache.__encrypted === true
				if (!isFullEnvelope) {
					const cacheContext: IEncryptionContext = {
						...this.buildEncryptionContext(encOptions, url, requestMethod, isServer),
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

		this.lastUrl = url;
		this.lastOptions = options;

		if (isGetRequest && (finalData !== undefined && finalData !== null)) {
			this.invokeDataReceivedCallback(finalData, options?._generation);
		}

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
