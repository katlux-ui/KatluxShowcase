import { ECacheStrategy, type IRequestOptions } from './types'
import { CacheProviderFactory } from '../CacheProvider/CacheProviderFactory'

export class RequestProvider {
	async request<T>(url: string, options: IRequestOptions): Promise<T> {
		const { cacheStrategy, lifetime, key } = options
		const cacheKey = key || url

		let provider = cacheStrategy ? CacheProviderFactory.getProvider(cacheStrategy) : null

		// 1. Check Cache (Providers handle hydration checks now)
		if (provider) {
			const cached = provider.get<T>(cacheKey)
			if (cached) return cached
		}

		// 2. Perform Request
		const res = await $fetch<T>(url, {
			method: options.method || 'GET',
			body: options.body,
			headers: options.headers
		})
		const responseData = res as T

		// 3. Save to Cache (Providers handle SSR payload writing for hydration)
		if (provider && lifetime && responseData) {
			provider.set(cacheKey, responseData, lifetime)
		}

		return responseData
	}
}
