import { ECacheStrategy, type IRequestOptions } from './types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'
import { ACacheProvider } from '../CacheProvider/ACacheProvider'
import { useNuxtApp } from '#app'

export class RequestProvider {
	cacheProvider: ACacheProvider | null = null
	cacheLifetime: number | null = null
	constructor(provider?: ACacheProvider | ECacheStrategy, lifetime?: number) {
		if (provider) this.setCacheProvider(provider)
		if (lifetime) this.setCacheLifetime(lifetime)
	}

	setCacheProvider(provider: ACacheProvider | ECacheStrategy): void {
		if (provider instanceof ACacheProvider) this.cacheProvider = provider
		else this.cacheProvider = CacheProviderFactory.getProvider(provider)
	}
	setCacheLifetime(lifetime: number): void {
		this.cacheLifetime = lifetime
	}

	async request<T>(url: string, options?: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, key, query, body, headers, method } = options || { cacheStrategy: null, lifetime: null, key: null, query: {}, body: null, headers: {}, method: "GET" }
		const cacheKey = key || url + JSON.stringify(query) + JSON.stringify(body) + JSON.stringify(headers) + method

		this.cacheProvider = cacheStrategy ? CacheProviderFactory.getProvider(cacheStrategy) : this.cacheProvider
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
			const cached = this.cacheProvider.get<T>(cacheKey, nuxtApp)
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
			this.cacheProvider.set(cacheKey, responseData, cacheLifetime, nuxtApp)
		}

		return responseData
	}
}
