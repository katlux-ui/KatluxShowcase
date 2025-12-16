// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { ECacheStrategy, type IRequestOptions } from '../types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { useNuxtApp } from '#app'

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
	cacheLifetime: number | null = 60 * 60 * 1000
	cacheKey: string = ""
	deduplicate: boolean = true
	private static requestQueue: IQueuedRequest[] = []
	private static executing: boolean = false
	private static requestsInFlight: Map<string, Promise<any>> = new Map()

	constructor(provider?: ACacheProvider | ECacheStrategy, lifetime?: number, cacheKey?: string, deduplicate?: boolean) {
		if (cacheKey) this.cacheKey = cacheKey
		if (provider) this.setCacheProvider(provider, cacheKey)
		if (lifetime) this.setCacheLifetime(lifetime)
		if (deduplicate !== undefined) this.setDeduplicate(deduplicate)
	}

	setCacheProvider(provider?: ACacheProvider | ECacheStrategy, cacheKey?: string): void {
		const key = cacheKey || this.cacheKey
		if (!key && typeof provider !== 'object') {
			console.warn("RequestProvider: cacheKey is required when setting a cache strategy")
		}

		if (provider instanceof ACacheProvider) this.cacheProvider = provider
		else if (key && provider) this.cacheProvider = CacheProviderFactory.getProvider(provider, key)
	}
	setCacheLifetime(lifetime: number): void {
		this.cacheLifetime = lifetime
	}
	setDeduplicate(deduplicate: boolean): void {
		this.deduplicate = deduplicate
	}

	registerRequest<T>(url: string, options?: IRequestOptions): Promise<T> {
		// Generate unique key for deduplication
		const { query, body, headers, method } = options || { query: {}, body: null, headers: {}, method: "GET" }
		const uniqueKey = url + JSON.stringify(query) + JSON.stringify(body) + JSON.stringify(headers) + method

		// Check if identical request is already in flight
		// Only checks if deduplicate is set to true on the instance or the request options
		// Default to TRUE if not specified (options?.deduplicate might be undefined)
		const shouldDeduplicate = options?.deduplicate ?? this.deduplicate

		if (shouldDeduplicate && RequestProvider.requestsInFlight.has(uniqueKey)) {
			// Return existing promise
			return RequestProvider.requestsInFlight.get(uniqueKey) as Promise<T>
		}

		const nuxtApp = tryGetNuxtApp()
		const promise = new Promise<T>((resolve, reject) => {
			RequestProvider.requestQueue.push({
				url,
				options,
				instance: this,
				nuxtApp,
				resolve: resolve as (value: unknown) => void,
				reject: reject as (error: Error) => void
			})
			// Automatically execute requests as soon as they are registered
			RequestProvider.executeAll()
		}).finally(() => {
			// Remove from inflight map when settled
			if (shouldDeduplicate) {
				RequestProvider.requestsInFlight.delete(uniqueKey)
			}
		})

		// Store in inflight map
		if (shouldDeduplicate) {
			RequestProvider.requestsInFlight.set(uniqueKey, promise)
		}

		return promise
	}

	static registerAndExecute<T>(
		registerFn: () => Promise<T>
	): Promise<T> {
		// Register the request and return the promise
		// Execution happens automatically when the request is registered
		return registerFn()
	}

	static executeAll(): void {
		if (RequestProvider.executing) {
			// If already executing, schedule another execution after current one finishes
			Promise.resolve().then(() => {
				if (!RequestProvider.executing && RequestProvider.requestQueue.length > 0) {
					RequestProvider.executeAll()
				}
			})
			return
		}

		if (RequestProvider.requestQueue.length === 0) return

		RequestProvider.executing = true
		const queue = [...RequestProvider.requestQueue]
		RequestProvider.requestQueue = []

		// Execute all requests asynchronously without awaiting
		// Fire off all requests in parallel
		queue.forEach((queuedRequest) => {
			const execute = () => {
				// Don't await - fire and forget, but still resolve/reject the promise
				// Use the instance's request method to preserve cache settings
				queuedRequest.instance.request(queuedRequest.url, queuedRequest.options)
					.then((result) => queuedRequest.resolve?.(result))
					.catch((error) => queuedRequest.reject?.(error instanceof Error ? error : new Error(String(error))))
			}

			if (queuedRequest.nuxtApp) {
				queuedRequest.nuxtApp.runWithContext(execute)
			} else {
				execute()
			}
		})

		// Reset executing flag after a microtask to allow requests to start
		// Also check if there are more requests queued and execute them
		Promise.resolve().then(() => {
			RequestProvider.executing = false
			// If there are more requests queued, execute them
			if (RequestProvider.requestQueue.length > 0) {
				RequestProvider.executeAll()
			}
		})
	}

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, key, query, body, headers, method, cacheKey } = options || { cacheStrategy: null, lifetime: null, key: null, query: {}, body: null, headers: {}, method: "GET", cacheKey: null }
		const uniqueKey: string = key || (url + JSON.stringify(query) + JSON.stringify(body) + JSON.stringify(headers) + method)

		// Use provided cacheKey or fallback to instance cacheKey or use url as cacheKey if nothing else
		// Actually if they provide cacheStrategy in options, they should provide cacheKey/contextKey in options or we can't create provider properly
		// Let's use url as default cacheKey namespace if none provided, though it might be too granular.
		const effectiveCacheKey = cacheKey || this.cacheKey || url

		this.cacheProvider = cacheStrategy ? CacheProviderFactory.getProvider(cacheStrategy, effectiveCacheKey) : this.cacheProvider
		const cacheLifetime = lifetime || this.cacheLifetime

		// 0. Capture Context
		let nuxtApp = null
		try {
			nuxtApp = useNuxtApp()
		} catch {
			// context not available
		}

		// 1. Check Cache (Providers handle hydration checks now)
		if (this.cacheProvider) {

			const cached = await this.cacheProvider.get<T>(uniqueKey, nuxtApp)
			if (cached) return cached
		}

		// 2. Perform Request
		const res = await $fetch<T>(url, {
			method: method || 'GET',
			body: body,
			headers: headers,
			query: query
		})
		const responseData = res as T

		// 3. Save to Cache (Providers handle SSR payload writing for hydration)
		// Pass captured nuxtApp context to ensure writing to payload works even if async context is lost
		if (this.cacheProvider && cacheLifetime && responseData) {
			await this.cacheProvider.set(uniqueKey, responseData, cacheLifetime, nuxtApp)
		}

		return responseData
	}
}


function tryGetNuxtApp() {
	try {
		return useNuxtApp()
	} catch (e) {
		return null
	}
}
