/**
 * nuxtAdapter.ts — Nuxt 3 implementation of ISSRHydrationAdapter.
 * Bridges to Nuxt 3's useNuxtData, useAsyncData, and useNuxtApp when running in Nuxt.
 */

import type { ISSRHydrationAdapter } from './types'
import { DefaultHydrationAdapter } from './defaultAdapter'

function getGlobalNuxt(): any {
	if (typeof (globalThis as any).useNuxtApp === 'function') {
		try {
			return (globalThis as any).useNuxtApp()
		} catch {
			return null
		}
	}
	return null
}

export class NuxtHydrationAdapter implements ISSRHydrationAdapter {
	private fallback = new DefaultHydrationAdapter()

	getSSRData<T>(key: string, context?: any): T | null {
		const app = context || getGlobalNuxt()
		if (app?.runWithContext && typeof (globalThis as any).useNuxtData === 'function') {
			try {
				const res = app.runWithContext(() => (globalThis as any).useNuxtData(key))
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		} else if (typeof (globalThis as any).useNuxtData === 'function') {
			try {
				const res = (globalThis as any).useNuxtData(key)
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		}

		return this.fallback.getSSRData<T>(key, context)
	}

	async fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: any): Promise<T | null> {
		const app = context || getGlobalNuxt()
		if (app?.runWithContext && typeof (globalThis as any).useAsyncData === 'function') {
			try {
				const res: any = await app.runWithContext(() => (globalThis as any).useAsyncData(key, fetcher))
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		} else if (typeof (globalThis as any).useAsyncData === 'function') {
			try {
				const res: any = await (globalThis as any).useAsyncData(key, fetcher)
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		}

		return this.fallback.fetchWithSSR<T>(key, fetcher, context)
	}

	clearSSRData(key: string, context?: any): void {
		const app = context || getGlobalNuxt()
		if (app?.runWithContext && typeof (globalThis as any).clearNuxtData === 'function') {
			try {
				app.runWithContext(() => (globalThis as any).clearNuxtData(key))
			} catch {}
		} else if (typeof (globalThis as any).clearNuxtData === 'function') {
			try {
				(globalThis as any).clearNuxtData(key)
			} catch {}
		}

		this.fallback.clearSSRData(key, context)
	}

	getSSRPayload(context?: any): Record<string, any> | null {
		const app = context || getGlobalNuxt()
		const payload = app?.payload?.data || app?.ssrContext?.payload?.data
		if (payload) return payload

		return this.fallback.getSSRPayload(context)
	}
}
