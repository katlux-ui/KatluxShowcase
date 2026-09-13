import type { ISSRHydrationAdapter } from '@katlux/providers'
import { DefaultHydrationAdapter } from '@katlux/providers'
import { useNuxtApp, useNuxtData, useAsyncData, clearNuxtData } from '#app'

export class NuxtHydrationAdapter implements ISSRHydrationAdapter {
	private fallback = new DefaultHydrationAdapter()

	private getApp(context?: any): any {
		if (context?.runWithContext) return context
		if (context?.ssrContext) return context
		try {
			return useNuxtApp()
		} catch {
			return null
		}
	}

	getSSRData<T>(key: string, context?: any): T | null {
		const app = this.getApp(context)
		if (app?.runWithContext) {
			try {
				const res = app.runWithContext(() => useNuxtData(key))
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		} else {
			try {
				const res = useNuxtData(key)
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		}

		return this.fallback.getSSRData<T>(key, context)
	}

	async fetchWithSSR<T>(key: string, fetcher: () => Promise<T>, context?: any): Promise<T | null> {
		const cached = this.getSSRData<T>(key, context)
		if (cached) return cached

		const app = this.getApp(context)
		if (app?.runWithContext) {
			try {
				const res: any = await app.runWithContext(() => useAsyncData(key, fetcher, { dedupe: 'defer' }))
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		} else {
			try {
				const res: any = await useAsyncData(key, fetcher, { dedupe: 'defer' })
				const val = res?.data?.value ?? res?.data ?? res
				if (val !== undefined && val !== null) return val as T
			} catch {}
		}

		return this.fallback.fetchWithSSR<T>(key, fetcher, context)
	}

	clearSSRData(key: string, context?: any): void {
		const app = this.getApp(context)
		if (app?.runWithContext) {
			try {
				app.runWithContext(() => clearNuxtData(key))
			} catch {}
		} else {
			try {
				clearNuxtData(key)
			} catch {}
		}

		this.fallback.clearSSRData?.(key, context)
	}

	getSSRPayload(context?: any): Record<string, any> | null {
		const app = this.getApp(context)
		const payload = app?.payload?.data || app?.ssrContext?.payload?.data
		if (payload) return payload

		return this.fallback.getSSRPayload?.(context) ?? null
	}
}
