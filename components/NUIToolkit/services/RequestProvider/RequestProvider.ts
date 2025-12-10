import { ECacheStrategy, type IRequestOptions } from '../types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { useNuxtApp } from '#app'

export class RequestProvider {
	cacheProvider: ACacheProvider | null = null
	cacheLifetime: number | null = null
	cacheKey: string = ""
	constructor(provider?: ACacheProvider | ECacheStrategy, lifetime?: number, cacheKey?: string) {
		if (cacheKey) this.cacheKey = cacheKey
		if (provider) this.setCacheProvider(provider, cacheKey)
		if (lifetime) this.setCacheLifetime(lifetime)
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
		} catch (e) {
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
