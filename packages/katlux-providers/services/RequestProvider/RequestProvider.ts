import { ECacheStrategy, type IRequestOptions } from '../types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { RequestQueue } from './RequestQueue'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import { $fetch } from 'ofetch'

interface IQueuedRequest {
	url: string
	options?: IRequestOptions
	instance: RequestProvider
	nuxtApp?: any
	resolve?: (value: unknown) => void
	reject?: (error: Error) => void
}

export class RequestProvider {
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
	private dataReceivedCallback?: (data: any) => void;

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

	onDataReceived(callback: (data: any) => void): void {
		this.dataReceivedCallback = callback;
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

	private getUniqueKey(url: string, options?: IRequestOptions): string {
		const namespace = options?.cacheKey || this.cacheKey
		if (options?.key) return namespace ? `${namespace}:${options.key}` : options.key
		const { query, body, headers, method } = options || {}

		// Stable stringification: treats undefined as null for consistency
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? null : val)

		const baseKey = [
			url,
			stableStringify(query || {}),
			stableStringify(body || null),
			stableStringify(headers || {}),
			method || 'GET'
		].join('|')

		return namespace ? `${namespace}:${baseKey}` : baseKey
	}

	registerRequest<T>(url: string, options?: IRequestOptions): Promise<T> {
		const method = options?.method || 'GET'
		const shouldQueue = options?.queue ?? this.queue
		const tags = options?.tags || this.tags
		const label = options?.label || options?.queueLabel

		// If queue mode is enabled and this is a mutation — enqueue instead of sending
		if (shouldQueue && method !== 'GET') {
			return RequestQueue.enqueue({
				url,
				method: method as 'POST' | 'PUT' | 'PATCH' | 'DELETE',
				options: options || {},
				tags,
				label
			}) as unknown as Promise<T>
		}

		const uniqueKey = this.getUniqueKey(url, options)
		const shouldDeduplicate = options?.deduplicate ?? this.deduplicate

		if (shouldDeduplicate && RequestProvider.requestsInFlight.has(uniqueKey)) {
			const inflightPromise = RequestProvider.requestsInFlight.get(uniqueKey) as Promise<T>
			return inflightPromise.then((result) => {
				this.lastUrl = url;
				this.lastOptions = options;
				if (this.dataReceivedCallback && method === 'GET') {
					this.dataReceivedCallback(result);
				}
				return result;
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
				RequestProvider.requestsInFlight.delete(uniqueKey)
			}
		})

		if (shouldDeduplicate) {
			RequestProvider.requestsInFlight.set(uniqueKey, promise)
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

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, query, body, headers, method } = options || {}
		const uniqueKey = this.getUniqueKey(url, options)

		// Get context if possible (environment agnostic)
		const nuxtApp = options?.nuxtApp
		let serverHeaders = {}

		if (nuxtApp && import.meta.server) {
			// Use h3's getRequestHeader — works on Node, Cloudflare Workers, Bun, Deno
			const event = (nuxtApp as any).ssrContext?.event
			if (event) {
				const { getRequestHeader } = await import('h3')
				const cookieHeader = getRequestHeader(event, 'cookie')
				if (cookieHeader) {
					serverHeaders = { cookie: cookieHeader }
				}
			}
		}

		const provider = cacheStrategy
			? await CacheProviderFactory.getProvider(cacheStrategy)
			: (this.cacheProvider || (this.cacheStrategy ? await CacheProviderFactory.getProvider(this.cacheStrategy) : null))
		const cacheLifetime = lifetime || this.cacheLifetime

		// Use 'GET' as default if method is undefined
		const requestMethod = method || 'GET'
		const isGetRequest = requestMethod === 'GET'

		// 1. Check Cache (Only for GET requests and if NOT disabled)
		if (provider && isGetRequest && !options?.disableCache) {
			const cached = await provider.get<T>(uniqueKey, nuxtApp)
			if (cached) {
				this.lastUrl = url;
				this.lastOptions = options;
				
				if (this.dataReceivedCallback) {
					this.dataReceivedCallback(cached);
				}
				
				return cached
			}
		}


		// 2. Perform Request
		const fetchOptions: any = {
			method: requestMethod,
			body: body,
			headers: { ...headers, ...serverHeaders },
			query: query,
			...(options?.disableCache ? { cache: 'no-store' } : {})
		}

		// $fetch is universal in Nuxt 3
		const fetchFn = (globalThis as any).$fetch || $fetch
		const responseData = await fetchFn(url, fetchOptions)

		let finalData = responseData
		if (!finalData && provider && isGetRequest) {
			const cached = await provider.get<T>(uniqueKey, nuxtApp)
			if (cached) {
				finalData = cached
			}
		}

		// 3. Save to Cache (Only for GET requests)
		if (provider && cacheLifetime && finalData && isGetRequest) {
			await provider.set(uniqueKey, finalData, cacheLifetime, nuxtApp)
		}

		this.lastUrl = url;
		this.lastOptions = options;

		if (this.dataReceivedCallback && isGetRequest && finalData) {
			this.dataReceivedCallback(finalData);
		}

		const requestTags = options?.tags || this.tags
		// Notify registry after a successful non-GET request
		if (requestTags.length > 0 && requestMethod !== 'GET') {
			RequestProviderRegistry.notifyMutation(requestTags)
		}

		return finalData
	}
}
