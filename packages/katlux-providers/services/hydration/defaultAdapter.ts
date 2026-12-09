/**
 * defaultAdapter.ts — Framework-agnostic default implementation of ISSRHydrationAdapter.
 * Pure Vanilla JS / React / Node.js with zero framework dependencies.
 */

import type { ISSRHydrationAdapter } from './types'

export class DefaultHydrationAdapter implements ISSRHydrationAdapter {
	getSSRData<T>(key: string, context?: any): T | null {
		// 1. Check explicit SSR context passed via options
		const contextData = context?.payload?.data?.[key] ?? context?.ssrContext?.payload?.data?.[key]
		if (contextData !== undefined && contextData !== null) {
			return contextData as T
		}

		// 2. Check universal browser hydration payloads (Katlux, Next.js, or generic initial state)
		if (typeof window !== 'undefined') {
			const win = window as any
			const clientData =
				win.__KATLUX_DATA__?.[key] ??
				win.__SSR_DATA__?.[key] ??
				win.__INITIAL_DATA__?.[key] ??
				win.__NEXT_DATA__?.props?.pageProps?.[key]

			if (clientData !== undefined && clientData !== null) {
				return clientData as T
			}
		}

		return null
	}

	async fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: any): Promise<T | null> {
		// 1. If SSR data exists, reuse without re-fetching
		const cached = this.getSSRData<T>(key, context)
		if (cached !== null) {
			return cached
		}

		// 2. Fetch data directly
		const result = await fetcher()

		// Cache in SSR context if present on server
		if (context?.payload?.data) {
			context.payload.data[key] = result
		} else if (context?.ssrContext?.payload?.data) {
			context.ssrContext.payload.data[key] = result
		}

		return result
	}

	clearSSRData(key: string, context?: any): void {
		if (context?.payload?.data) {
			Reflect.deleteProperty(context.payload.data, key)
		}
		if (context?.ssrContext?.payload?.data) {
			Reflect.deleteProperty(context.ssrContext.payload.data, key)
		}
		if (typeof window !== 'undefined') {
			const win = window as any
			if (win.__KATLUX_DATA__?.payload?.data) Reflect.deleteProperty(win.__KATLUX_DATA__.payload.data, key)
			if (win.__SSR_DATA__?.payload?.data) Reflect.deleteProperty(win.__SSR_DATA__.payload.data, key)
			if (win.__INITIAL_DATA__?.payload?.data) Reflect.deleteProperty(win.__INITIAL_DATA__.payload.data, key)
		}
	}

	getSSRPayload(context?: any): Record<string, any> | null {
		if (context?.payload?.data) return context.payload.data
		if (context?.ssrContext?.payload?.data) return context.ssrContext.payload.data

		if (typeof window !== 'undefined') {
			const win = window as any
			return (
				win.__KATLUX_DATA__?.payload?.data ||
				win.__KATLUX_DATA__ ||
				win.__SSR_DATA__?.payload?.data ||
				win.__SSR_DATA__ ||
				win.__INITIAL_DATA__?.payload?.data ||
				win.__INITIAL_DATA__ ||
				null
			)
		}

		return null
	}
}
