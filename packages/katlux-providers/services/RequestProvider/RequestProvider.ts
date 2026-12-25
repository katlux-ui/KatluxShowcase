import type { ECacheStrategy, IRequestOptions, IQueuedRequest, InFlightSubscriber, InFlightBridge, IRequestContextLike, IRequestEventLike } from '../types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { RequestQueue } from './RequestQueue'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import { createEncryptionProvider } from '../EncryptionProvider/encryptionFactory'
import { isForbiddenKeyringKid, lookupKeyringEntry } from '../EncryptionProvider/cryptoUtils'
import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../EncryptionProvider/types'
import { $fetch, type FetchOptions } from 'ofetch'
import { resolveFullRequestUrl } from './requestHelpers/queueSerializationHelpers'
import {
	buildRequestEncryptionContext,
	computeRequestUniqueKey,
	isBinaryOrFormPayload,
	isPayloadEncrypted,
	isSameOriginUrl,
	isServerContext,
	resetEphemeralDiscriminators,
	resolveEffectiveContext,
	resolveSsrCookieHeader
} from './requestHelpers/requestIdentityHelpers'
import {
	attachInFlightAbortListener,
	decryptResponsePayloadIfNeeded,
	evaluateCacheEligibility,
	prepareDataForCacheWrite,
	prepareEncryptedQueuedBody
} from './requestHelpers/requestExecutionHelpers'

export class RequestProvider {
	private static _activeProvidersWithEncryption: Set<WeakRef<RequestProvider>> = new Set()
	private static _providerWeakRefs: WeakMap<RequestProvider, WeakRef<RequestProvider>> = new WeakMap()
	private static _providerRegistryCleanup: FinalizationRegistry<WeakRef<RequestProvider>> | null =
		typeof FinalizationRegistry !== 'undefined'
			? new FinalizationRegistry<WeakRef<RequestProvider>>((ref) => {
				RequestProvider._activeProvidersWithEncryption.delete(ref)
			})
			: null

	private static unregisterEncryptedProvider(provider: RequestProvider): void {
		const existingRef = this._providerWeakRefs.get(provider)
		if (existingRef) {
			this._activeProvidersWithEncryption.delete(existingRef)
			this._providerWeakRefs.delete(provider)
			this._providerRegistryCleanup?.unregister(existingRef)
		}
	}

	private static getLiveEncryptedProviders(): RequestProvider[] {
		const liveProviders: RequestProvider[] = []
		for (const ref of this._activeProvidersWithEncryption) {
			const provider = ref.deref()
			if (!provider || !provider.encryption?.enabled) {
				this._activeProvidersWithEncryption.delete(ref)
				this._providerRegistryCleanup?.unregister(ref)
				if (provider) this._providerWeakRefs.delete(provider)
				continue
			}
			liveProviders.push(provider)
		}
		return liveProviders
	}

	static resolveCipherProvider(kid?: string): IEncryptionProvider | undefined {
		const ambientCtx = resolveEffectiveContext(undefined, RequestProvider.contextResolver)
		if (isServerContext(ambientCtx)) {
			return undefined
		}

		const providers = this.getLiveEncryptedProviders().reverse()
		if (kid) {
			if (isForbiddenKeyringKid(kid)) {
				return undefined
			}
			for (const p of providers) {
				const enc = p.encryption
				if (!enc?.enabled) continue
				const customProvider = enc.customProvider
				const matchesCustom = Boolean(
					customProvider && (
						(typeof customProvider.getActiveKid === 'function' && customProvider.getActiveKid() === kid) ||
						(typeof customProvider.getKeyring === 'function' && lookupKeyringEntry(customProvider.getKeyring(), kid) !== undefined)
					)
				)
				if (
					enc.kid === kid ||
					enc.keyId === kid ||
					enc.activeKid === kid ||
					lookupKeyringEntry(enc.keys, kid) !== undefined ||
					matchesCustom
				) {
					return p.getCipherProvider(enc)
				}
			}
			return undefined
		}

		if (providers.length === 1 && providers[0].encryption?.enabled) {
			return providers[0].getCipherProvider(providers[0].encryption)
		}
		return undefined
	}

	/**
	 * Clears ephemeral session key discriminators. Used for testing fresh runtime sessions.
	 */
	static resetEphemeralKeyDiscriminators(): void {
		resetEphemeralDiscriminators()
		RequestProvider.inFlightBridges.clear()
		for (const ref of RequestProvider._activeProvidersWithEncryption) {
			RequestProvider._providerRegistryCleanup?.unregister(ref)
			const provider = ref.deref()
			if (provider) {
				RequestProvider._providerWeakRefs.delete(provider)
			}
		}
		RequestProvider._activeProvidersWithEncryption.clear()
	}

	cacheProvider: ACacheProvider | null = null
	cacheStrategy?: ECacheStrategy
	cacheLifetime: number | null = 60 * 60 * 1000
	deduplicate: boolean = true
	cacheKey: string = ''
	tags: string[] = []
	queue: boolean = false

	private static requestQueue: IQueuedRequest[] = []
	private static executing: boolean = false
	private static requestsInFlight: Map<string, Promise<unknown>> = new Map()
	private static inFlightBridges: Map<string, InFlightBridge> = new Map()
	private static contextResolver?: (options?: IRequestOptions) => unknown

	public static setContextResolver(resolver: ((options?: IRequestOptions) => unknown) | undefined): void {
		RequestProvider.contextResolver = resolver
	}

	public static getContextResolver(): ((options?: IRequestOptions) => unknown) | undefined {
		return RequestProvider.contextResolver
	}

	private lastUrl?: string
	private lastOptions?: IRequestOptions
	private dataReceivedCallback?: (data: unknown, generation?: number, url?: string) => void

	encryption?: IProviderEncryptionOptions
	private _cachedCipherProvider?: IEncryptionProvider
	private _lastEncryptionConfig?: IProviderEncryptionOptions
	private _scopedCipherProviders = new WeakMap<IProviderEncryptionOptions, IEncryptionProvider>()

	constructor(provider?: ACacheProvider | ECacheStrategy, lifetime?: number, deduplicate?: boolean) {
		if (provider) this.setCacheProvider(provider)
		if (lifetime) this.setCacheLifetime(lifetime)
		if (deduplicate !== undefined) this.setDeduplicate(deduplicate)
	}

	setCacheProvider(provider?: ACacheProvider | ECacheStrategy): void {
		if (!provider) {
			console.warn('RequestProvider: provider is required')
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

	setCacheLifetime(lifetime: number): void { this.cacheLifetime = lifetime }
	setDeduplicate(deduplicate: boolean): void { this.deduplicate = deduplicate }
	setQueue(queue: boolean): void { this.queue = queue }

	private disposeCipherInstance(provider?: IEncryptionProvider): void {
		if (!provider) return
		if (typeof provider.dispose === 'function') {
			try { provider.dispose() } catch { /* ignore best-effort cipher disposal error */ }
		} else if (typeof provider.clearKeys === 'function') {
			try { provider.clearKeys() } catch { /* ignore best-effort key cleanup error */ }
		}
	}

	private registerEncryptedProvider(contextOverride?: unknown): void {
		RequestProvider.unregisterEncryptedProvider(this)
		if (!this.encryption?.enabled) return
		const ctx = contextOverride ?? this.resolveContext()
		if (isServerContext(ctx)) return
		if (typeof WeakRef === 'undefined') return
		const ref = new WeakRef(this)
		RequestProvider._providerWeakRefs.set(this, ref)
		RequestProvider._activeProvidersWithEncryption.add(ref)
		RequestProvider._providerRegistryCleanup?.register(this, ref, ref)
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this._lastEncryptionConfig && this._lastEncryptionConfig !== encryption) {
			const scopedOld = this._scopedCipherProviders.get(this._lastEncryptionConfig)
			if (scopedOld && scopedOld !== this._cachedCipherProvider) this.disposeCipherInstance(scopedOld)
			this._scopedCipherProviders.delete(this._lastEncryptionConfig)
		}
		if (this._cachedCipherProvider && this._lastEncryptionConfig !== encryption) {
			this.disposeCipherInstance(this._cachedCipherProvider)
		}
		this.encryption = encryption
		this._cachedCipherProvider = undefined
		this._lastEncryptionConfig = undefined
		this.registerEncryptedProvider()
	}

	clearEncryption(): void {
		for (const cfg of [this.encryption, this._lastEncryptionConfig]) {
			if (!cfg) continue
			const scoped = this._scopedCipherProviders.get(cfg)
			if (scoped && scoped !== this._cachedCipherProvider) this.disposeCipherInstance(scoped)
			this._scopedCipherProviders.delete(cfg)
		}
		if (this._cachedCipherProvider) this.disposeCipherInstance(this._cachedCipherProvider)
		this.encryption = undefined
		this._cachedCipherProvider = undefined
		this._lastEncryptionConfig = undefined
		RequestProvider.unregisterEncryptedProvider(this)
	}

	/**
	 * Disposes this RequestProvider instance, wiping cached cipher material,
	 * removing static registry references, and releasing captured context/callbacks.
	 */
	dispose(): void {
		this.clearEncryption()
		RequestProviderRegistry.unregister(this)
		this.lastUrl = undefined
		this.lastOptions = undefined
		this.dataReceivedCallback = undefined
	}

	onDataReceived<T = unknown>(callback: (data: T, generation?: number, url?: string) => void): void {
		this.dataReceivedCallback = callback as (data: unknown, generation?: number, url?: string) => void
	}

	private invokeDataReceivedCallback(data: unknown, generation?: number, url?: string): void {
		if (!this.dataReceivedCallback) return
		try {
			this.dataReceivedCallback(data, generation, url)
		} catch (err) {
			console.error('[RequestProvider] dataReceivedCallback threw an error:', err)
		}
	}

	private finalizeResponse(url: string, options: IRequestOptions | undefined, data: unknown, emitCallback: boolean): void {
		if (options?.sideChannel) return
		const requestMethod = (options?.method || 'GET').toUpperCase()
		if (requestMethod === 'GET' || options?.isQuery) {
			this.lastUrl = url
			if (options && (isServerContext(options.context) || options.event)) {
				const { context: _serverCtx, event: _serverEvt, ...rest } = options
				this.lastOptions = rest
			} else {
				this.lastOptions = options
			}
		}
		if (emitCallback) this.invokeDataReceivedCallback(data, options?._generation, url)
	}

	hasLastUrl(): boolean { return !!this.lastUrl }

	async refresh(hardRefresh: boolean = false): Promise<unknown> {
		if (!this.dataReceivedCallback) return null
		if (!this.lastUrl) {
			console.warn('[RequestProvider] refresh called before any request was made.')
			return null
		}
		const options: IRequestOptions = { ...this.lastOptions }
		delete options.signal
		if (options.method && options.method.toUpperCase() !== 'GET' && !options.isQuery) {
			console.warn('[RequestProvider] refresh skipped because last recorded request is not a GET or query request.')
			return null
		}
		if (hardRefresh) options.disableCache = true
		return this.request(this.lastUrl, options)
	}

	private resolveContext(options?: IRequestOptions): IRequestContextLike | null {
		return resolveEffectiveContext(options, RequestProvider.contextResolver)
	}

	private getInFlightMap(options?: IRequestOptions): Map<string, Promise<unknown>> {
		return this.getInFlightContainer(options, '__katluxRequestsInFlight', RequestProvider.requestsInFlight)
	}

	private getInFlightBridgeMap(options?: IRequestOptions): Map<string, InFlightBridge> {
		return this.getInFlightContainer(options, '__katluxInFlightBridges', RequestProvider.inFlightBridges)
	}

	private isDataEncrypted(provider: IEncryptionProvider, data: unknown): boolean {
		return isPayloadEncrypted(provider, data)
	}

	private buildEncryptionContext(
		encOptions: IProviderEncryptionOptions,
		url: string,
		method: string,
		isServer: boolean = false
	): IEncryptionContext {
		return buildRequestEncryptionContext(encOptions, url, method, isServer)
	}

	private async decryptPayloadIfNeeded<T = unknown>(
		data: unknown,
		encOptions: IProviderEncryptionOptions | undefined,
		skipDecryption: boolean,
		url: string,
		requestMethod: string,
		isServer: boolean,
		query?: unknown
	): Promise<T> {
		return decryptResponsePayloadIfNeeded<T>(
			data,
			encOptions,
			skipDecryption,
			url,
			requestMethod,
			isServer,
			query,
			(o) => this.getCipherProvider(o)
		)
	}

	private getInFlightContainer<TVal>(options: IRequestOptions | undefined, eventKey: '__katluxRequestsInFlight' | '__katluxInFlightBridges', clientMap: Map<string, TVal>): Map<string, TVal> {
		const ctx = this.resolveContext(options)
		if (isServerContext(ctx)) {
			const event = (ctx?.event ?? ctx?.ssrContext?.event ?? (ctx?.node ? ctx : null)) as IRequestEventLike | null
			if (event) {
				if (!event.context) event.context = {}
				if (!event.context[eventKey]) event.context[eventKey] = new Map<string, TVal>()
				return event.context[eventKey] as Map<string, TVal>
			}
			return new Map<string, TVal>()
		}
		return clientMap
	}

	getUniqueKey(url: string, options?: IRequestOptions): string {
		const ctx = this.resolveContext(options)
		return computeRequestUniqueKey(url, options, this.cacheKey, this.encryption, ctx)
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

	registerRequest<T>(url: string, options?: IRequestOptions): Promise<T> {
		const effectiveOptions: IRequestOptions = { ...options }
		const resolvedCtx = resolveEffectiveContext(effectiveOptions, RequestProvider.contextResolver)
		if (resolvedCtx && !effectiveOptions.context) {
			effectiveOptions.context = resolvedCtx
		}
		if (!effectiveOptions.encryption && this.encryption) {
			effectiveOptions.encryption = this.encryption
		}

		const method = effectiveOptions.method || 'GET'
		const isQueryRequest = method.toUpperCase() === 'GET' || Boolean(effectiveOptions.isQuery)
		const shouldQueue = effectiveOptions.queue ?? this.queue
		const tags = effectiveOptions.tags || this.tags
		const label = effectiveOptions.label || effectiveOptions.queueLabel

		if (shouldQueue && !isQueryRequest) {
			return (async () => {
				const encOptions = effectiveOptions.encryption
				let effectiveBody = effectiveOptions.body
				if (encOptions?.enabled && effectiveBody !== undefined && effectiveBody !== null) {
					this.registerEncryptedProvider(resolvedCtx)
					effectiveBody = await prepareEncryptedQueuedBody(
						url, method, effectiveOptions.query, effectiveBody, encOptions,
						(opts) => this.getCipherProvider(opts)
					)
				}
				const { encryption: _enc, ...sanitizedEffective } = effectiveOptions
				return RequestQueue.enqueue({
					url,
					method: method as 'POST' | 'PUT' | 'PATCH' | 'DELETE',
					options: { ...sanitizedEffective, body: effectiveBody },
					tags,
					label
				})
			})() as unknown as Promise<T>
		}

		const inFlightMap = this.getInFlightContainer(effectiveOptions, '__katluxRequestsInFlight', RequestProvider.requestsInFlight)
		const bridgeMap = this.getInFlightContainer(effectiveOptions, '__katluxInFlightBridges', RequestProvider.inFlightBridges)
		const uniqueKey = this.getUniqueKey(url, effectiveOptions)
		const shouldDeduplicate = (options?.deduplicate ?? this.deduplicate) && isQueryRequest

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
							resolve(val as T)
						},
						reject
					}
					attachInFlightAbortListener(options?.signal, bridge, bridgeMap, inFlightMap, uniqueKey, subId, subscriber, reject)
					bridge.subscribers.set(subId, subscriber)
				})
			}

			const inflightPromise = inFlightMap.get(uniqueKey) as Promise<T>
			return inflightPromise.then((result) => {
				this.finalizeResponse(url, options, result, isQueryRequest)
				return result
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
			const bridge: InFlightBridge = { controller, subscribers: new Map(), nextId: 0 }
			bridgeMap.set(uniqueKey, bridge)

			const promise = new Promise<T>((resolve, reject) => {
				const subId = ++bridge.nextId
				const leaderSubscriber: InFlightSubscriber = {
					id: subId,
					signal: options?.signal,
					resolve: (val) => resolve(val as T),
					reject
				}
				attachInFlightAbortListener(options?.signal, bridge, bridgeMap, inFlightMap, uniqueKey, subId, leaderSubscriber, reject)
				bridge.subscribers.set(subId, leaderSubscriber)

				RequestProvider.requestQueue.push({
					url,
					options: { ...effectiveOptions, signal: controller.signal },
					instance: this,
					resolve: (val: unknown) => {
						const subs = Array.from(bridge.subscribers.values())
						bridge.subscribers.clear()
						for (const sub of subs) { sub.cleanup?.(); sub.resolve(val) }
					},
					reject: (err: unknown) => {
						const subs = Array.from(bridge.subscribers.values())
						bridge.subscribers.clear()
						for (const sub of subs) { sub.cleanup?.(); sub.reject(err) }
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

		return new Promise<T>((resolve, reject) => {
			RequestProvider.requestQueue.push({
				url,
				options: effectiveOptions,
				instance: this,
				resolve: resolve as (value: unknown) => void,
				reject: reject as (error: Error) => void
			})
			RequestProvider.executeAll()
		})
	}

	static executeAll(): void {
		if (RequestProvider.executing || RequestProvider.requestQueue.length === 0) return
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
			if (RequestProvider.requestQueue.length > 0) RequestProvider.executeAll()
		})
	}

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, query, body, headers, method } = options || {}
		const uniqueKey = this.getUniqueKey(url, options)
		const context = this.resolveContext(options)
		let serverHeaders: Record<string, string> = {}

		const isServer = isServerContext(context)
		const event = context?.event ?? context?.ssrContext?.event ?? (context?.node ? context : null)
		const isSameOrigin = isSameOriginUrl(url, context)

		if (isServer && isSameOrigin) {
			const cookieHeader = await resolveSsrCookieHeader(event, context)
			if (cookieHeader) serverHeaders = { cookie: cookieHeader }
		}

		const headerRecord = headers as Record<string, string | undefined> | undefined
		const hasExplicitCookie = Boolean(headerRecord?.cookie || headerRecord?.Cookie)
		if (isServer && !event && isSameOrigin && !hasExplicitCookie && !serverHeaders.cookie) {
			if (typeof console !== 'undefined' && console.warn) {
				console.warn(`[RequestProvider] SSR request to '${url}' executed without request event context; Cookie headers cannot be forwarded. Pass context with event or configure RequestProvider.setContextResolver().`)
			}
		}

		const provider = cacheStrategy
			? await CacheProviderFactory.getProvider(cacheStrategy)
			: (this.cacheProvider || (this.cacheStrategy ? await CacheProviderFactory.getProvider(this.cacheStrategy) : null))
		const cacheLifetime = lifetime !== undefined ? lifetime : this.cacheLifetime
		const requestMethod = (method || 'GET').toUpperCase()
		const isGetRequest = requestMethod === 'GET'
		const isQueryRequest = isGetRequest || Boolean(options?.isQuery)
		const encOptions = options?.encryption || this.encryption
		const skipDecryption = options?.skipDecryption ?? encOptions?.lazy ?? false

		const { canReadFromCache, canWriteToCache } = evaluateCacheEligibility({
			provider, cacheStrategy, cacheLifetime, isGetRequest, isQuery: Boolean(options?.isQuery),
			disableCache: options?.disableCache, isServer, event, encOptions, serverHeaders, headers
		})

		if (canReadFromCache) {
			const cached = await provider!.get<T>(uniqueKey, context)
			if (cached !== null && cached !== undefined) {
				try {
					const cachedData = await decryptResponsePayloadIfNeeded<T>(
						cached, encOptions, skipDecryption, url, requestMethod, isServer, query, (o) => this.getCipherProvider(o)
					)
					this.finalizeResponse(url, options, cachedData, true)
					return cachedData
				} catch (err) {
					if (typeof console !== 'undefined' && console.warn) {
						console.warn(`[RequestProvider] Failed to decrypt cached entry for '${uniqueKey}'; evicting stale cache entry and re-fetching.`, err)
					}
					try {
						await provider!.remove(uniqueKey, context)
					} catch {
						// Ignore cache removal errors so network recovery can proceed cleanly
					}
				}
			}
		}

		let effectiveBody = body
		if (encOptions?.enabled && effectiveBody !== undefined && effectiveBody !== null && !isGetRequest && !options?.isQuery && !isBinaryOrFormPayload(effectiveBody)) {
			const cipherProvider = this.getCipherProvider(encOptions)
			const effectiveUrl = resolveFullRequestUrl(url, query)
			effectiveBody = await cipherProvider.encrypt(
				effectiveBody,
				buildRequestEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
			)
		}

		const fetchOptions: FetchOptions<'json'> = {
			method: requestMethod,
			body: effectiveBody as BodyInit | Record<string, unknown> | null | undefined,
			headers: { ...serverHeaders, ...headers },
			query,
			...(options?.signal ? { signal: options.signal } : {}),
			...(options?.disableCache ? { cache: 'no-store' } : {})
		}

		const fetchFn = (globalThis as unknown as { $fetch?: typeof $fetch }).$fetch || $fetch
		const responseData = await fetchFn<T>(url, fetchOptions)

		if (canWriteToCache && responseData !== undefined && responseData !== null) {
			const dataToCache = await prepareDataForCacheWrite(
				responseData, encOptions, url, query, requestMethod, isServer, (o) => this.getCipherProvider(o)
			)
			await provider!.set(uniqueKey, dataToCache, cacheLifetime!, context)
		}

		let finalData = await decryptResponsePayloadIfNeeded<T>(
			responseData, encOptions, skipDecryption, url, requestMethod, isServer, query, (o) => this.getCipherProvider(o)
		)

		if ((finalData === undefined || finalData === null) && canReadFromCache) {
			const cached = await provider!.get<T>(uniqueKey, context)
			if (cached !== null && cached !== undefined) {
				try {
					finalData = await decryptResponsePayloadIfNeeded<T>(
						cached, encOptions, skipDecryption, url, requestMethod, isServer, query, (o) => this.getCipherProvider(o)
					)
				} catch (err) {
					if (typeof console !== 'undefined' && console.warn) {
						console.warn(`[RequestProvider] Failed to decrypt cached fallback entry for '${uniqueKey}'; evicting stale cache entry.`, err)
					}
					try {
						await provider!.remove(uniqueKey, context)
					} catch {
						// Ignore cache removal errors
					}
				}
			}
		}

		this.finalizeResponse(url, options, finalData, isQueryRequest && finalData !== undefined && finalData !== null)

		const requestTags = options?.tags || this.tags
		if (requestTags.length > 0 && !isQueryRequest) {
			try {
				await RequestProviderRegistry.notifyMutation(requestTags)
			} catch (err) {
				console.warn('[RequestProvider] notifyMutation failed:', err)
			}
		}

		return finalData
	}
}

RequestQueue.setDefaultCipherResolver((kid?: string) => RequestProvider.resolveCipherProvider(kid))
RequestQueue.onReset(() => {
	RequestProvider.resetEphemeralKeyDiscriminators()
})
