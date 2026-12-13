/**
 * defaultAdapter.ts — Framework-agnostic default implementation of ISSRHydrationAdapter.
 * Pure Vanilla JS / React / Node.js with zero framework dependencies.
 */

import type { ISSRHydrationAdapter } from './types'

interface IHydrationPayloadContainer {
	payload?: {
		data?: Record<string, unknown>
	}
	ssrContext?: {
		payload?: {
			data?: Record<string, unknown>
		}
	}
}

interface IBrowserHydrationWindow {
	__KATLUX_DATA__?: Record<string, unknown> & { payload?: { data?: Record<string, unknown> } }
	__SSR_DATA__?: Record<string, unknown> & { payload?: { data?: Record<string, unknown> } }
	__INITIAL_DATA__?: Record<string, unknown> & { payload?: { data?: Record<string, unknown> } }
	__NEXT_DATA__?: { props?: { pageProps?: Record<string, unknown> } }
}

function asHydrationContext(context: unknown): IHydrationPayloadContainer | null {
	return context && typeof context === 'object' ? (context as IHydrationPayloadContainer) : null
}

function getBrowserWindow(): IBrowserHydrationWindow | null {
	return typeof window !== 'undefined' ? (window as unknown as IBrowserHydrationWindow) : null
}

export class DefaultHydrationAdapter implements ISSRHydrationAdapter {
	getSSRData<T>(key: string, context?: unknown): T | null {
		// 1. Check explicit SSR context passed via options
		const ctx = asHydrationContext(context)
		const contextData = ctx?.payload?.data?.[key] ?? ctx?.ssrContext?.payload?.data?.[key]
		if (contextData !== undefined && contextData !== null) {
			return contextData as T
		}

		// 2. Check universal browser hydration payloads (Katlux, Next.js, or generic initial state)
		const win = getBrowserWindow()
		if (win) {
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

	async fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: unknown): Promise<T | null> {
		// 1. If SSR data exists, reuse without re-fetching
		const cached = this.getSSRData<T>(key, context)
		if (cached !== null) {
			return cached
		}

		// 2. Fetch data directly
		const result = await fetcher()

		// Cache in SSR context if present on server
		const ctx = asHydrationContext(context)
		if (ctx?.payload?.data) {
			ctx.payload.data[key] = result
		} else if (ctx?.ssrContext?.payload?.data) {
			ctx.ssrContext.payload.data[key] = result
		}

		return result
	}

	clearSSRData(key: string, context?: unknown): void {
		const ctx = asHydrationContext(context)
		if (ctx?.payload?.data) {
			Reflect.deleteProperty(ctx.payload.data, key)
		}
		if (ctx?.ssrContext?.payload?.data) {
			Reflect.deleteProperty(ctx.ssrContext.payload.data, key)
		}
		const win = getBrowserWindow()
		if (win) {
			if (win.__KATLUX_DATA__?.payload?.data) Reflect.deleteProperty(win.__KATLUX_DATA__.payload.data, key)
			if (win.__SSR_DATA__?.payload?.data) Reflect.deleteProperty(win.__SSR_DATA__.payload.data, key)
			if (win.__INITIAL_DATA__?.payload?.data) Reflect.deleteProperty(win.__INITIAL_DATA__.payload.data, key)
		}
	}

	getSSRPayload(context?: unknown): Record<string, unknown> | null {
		const ctx = asHydrationContext(context)
		if (ctx?.payload?.data) return ctx.payload.data
		if (ctx?.ssrContext?.payload?.data) return ctx.ssrContext.payload.data

		const win = getBrowserWindow()
		if (win) {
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
