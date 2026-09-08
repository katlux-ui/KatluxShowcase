/**
 * index.ts — Framework-agnostic hydration and platform bridge.
 * Provides unified, safe methods for SSR hydration, routing, and lifecycle hooks.
 */

import type { ISSRHydrationAdapter } from './types'
import { DefaultHydrationAdapter } from './defaultAdapter'
import { NuxtHydrationAdapter } from './nuxtAdapter'

export * from './types'
export { DefaultHydrationAdapter } from './defaultAdapter'
export { NuxtHydrationAdapter } from './nuxtAdapter'

let currentAdapter: ISSRHydrationAdapter | null = null

export function getHydrationAdapter(): ISSRHydrationAdapter {
	if (!currentAdapter) {
		if (typeof (globalThis as any).useNuxtApp === 'function') {
			currentAdapter = new NuxtHydrationAdapter()
		} else {
			currentAdapter = new DefaultHydrationAdapter()
		}
	}
	return currentAdapter
}

export function setHydrationAdapter(adapter: ISSRHydrationAdapter): void {
	currentAdapter = adapter
}

/**
 * Retrieve SSR state for a key. Returns null if not found.
 */
export function getSSRData<T>(key: string, context?: any): T | null {
	return getHydrationAdapter().getSSRData<T>(key, context)
}

/**
 * Execute fetcher with SSR caching/serialization or fallback directly.
 */
export async function fetchWithSSR<T>(
	key: string,
	fetcher: () => Promise<T>,
	context?: any
): Promise<T | null> {
	return await getHydrationAdapter().fetchWithSSR<T>(key, fetcher, context)
}

/**
 * Clear SSR data for a key.
 */
export function clearSSRData(key: string, context?: any): void {
	getHydrationAdapter().clearSSRData?.(key, context)
}

/**
 * Extract SSR payload dictionary for hydration of memory/storage caches.
 */
export function getSSRPayload(context?: any): Record<string, any> | null {
	return getHydrationAdapter().getSSRPayload?.(context) ?? null
}

/**
 * Safe platform app accessor.
 */
export function getPlatformApp(): any {
	if (typeof (globalThis as any).useNuxtApp === 'function') {
		try {
			return (globalThis as any).useNuxtApp()
		} catch {
			return null
		}
	}
	return null
}

/**
 * Safe route accessor with browser URLSearchParams fallback for React/Vanilla.
 */
export function getAppRoute(): { query: Record<string, any>; path?: string } | null {
	if (typeof (globalThis as any).useRoute === 'function') {
		try {
			return (globalThis as any).useRoute()
		} catch {}
	}
	if (typeof window !== 'undefined') {
		const searchParams = new URLSearchParams(window.location.search)
		const query: Record<string, any> = {}
		searchParams.forEach((val, key) => {
			query[key] = val
		})
		return { query, path: window.location.pathname }
	}
	return null
}

/**
 * Safe router accessor with window.history fallback for React/Vanilla.
 */
export function getAppRouter(): any {
	if (typeof (globalThis as any).useRouter === 'function') {
		try {
			return (globalThis as any).useRouter()
		} catch {}
	}
	if (typeof window !== 'undefined') {
		return {
			replace: (options: { query: Record<string, any> }) => {
				const url = new URL(window.location.href)
				// Clear current query parameters and set new ones
				url.search = ''
				if (options.query) {
					for (const [k, v] of Object.entries(options.query)) {
						if (v !== undefined && v !== null) {
							url.searchParams.set(k, String(v))
						}
					}
				}
				window.history.replaceState({}, '', url.toString())
			}
		}
	}
	return null
}

/**
 * Register a callback when platform hydration is ready or DOMContentLoaded.
 */
export function onPlatformReady(cb: () => void): void {
	if (typeof (globalThis as any).onNuxtReady === 'function') {
		try {
			(globalThis as any).onNuxtReady(cb)
			return
		} catch {}
	}
	if (typeof window !== 'undefined') {
		if (document.readyState === 'complete') {
			setTimeout(cb, 0)
		} else {
			window.addEventListener('DOMContentLoaded', cb, { once: true })
		}
	} else {
		setTimeout(cb, 0)
	}
}
