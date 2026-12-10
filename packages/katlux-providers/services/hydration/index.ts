/**
 * index.ts — Framework-agnostic hydration and platform bridge.
 * Provides unified, safe methods for SSR hydration, routing, and lifecycle hooks.
 */

import type { IAppRouter, IPlatformApp, ISSRHydrationAdapter } from './types'
import { DefaultHydrationAdapter } from './defaultAdapter'

export * from './types'
export { DefaultHydrationAdapter } from './defaultAdapter'

let currentAdapter: ISSRHydrationAdapter | null = null

export function getHydrationAdapter(): ISSRHydrationAdapter {
	if (!currentAdapter) {
		currentAdapter = new DefaultHydrationAdapter()
	}
	return currentAdapter
}

export function setHydrationAdapter(adapter: ISSRHydrationAdapter): void {
	currentAdapter = adapter
}

/**
 * Retrieve SSR state for a key. Returns null if not found.
 */
export function getSSRData<T>(key: string, context?: unknown): T | null {
	return getHydrationAdapter().getSSRData<T>(key, context)
}

/**
 * Execute fetcher with SSR caching/serialization or fallback directly.
 */
export async function fetchWithSSR<T>(
	key: string,
	fetcher: () => Promise<T>,
	context?: unknown
): Promise<T | null> {
	return await getHydrationAdapter().fetchWithSSR<T>(key, fetcher, context)
}

/**
 * Clear SSR data for a key.
 */
export function clearSSRData(key: string, context?: unknown): void {
	getHydrationAdapter().clearSSRData?.(key, context)
}

/**
 * Extract SSR payload dictionary for hydration of memory/storage caches.
 */
export function getSSRPayload(context?: unknown): Record<string, unknown> | null {
	return getHydrationAdapter().getSSRPayload?.(context) ?? null
}

/**
 * Safe platform app accessor.
 */
export function getPlatformApp(): IPlatformApp | null {
	const globalObj = globalThis as unknown as { useNuxtApp?: () => IPlatformApp }
	if (typeof globalObj.useNuxtApp === 'function') {
		try {
			return globalObj.useNuxtApp()
		} catch { /* ignore when Nuxt app context is unavailable */ }
	}
	return null
}

/**
 * Safe route accessor with browser URLSearchParams fallback for React/Vanilla.
 */
export function getAppRoute(): { query: Record<string, unknown>; path?: string } | null {
	if (typeof window !== 'undefined') {
		const searchParams = new URLSearchParams(window.location.search)
		const query: Record<string, unknown> = {}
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
export function getAppRouter(): IAppRouter | null {
	if (typeof window !== 'undefined') {
		return {
			replace: (options: { query: Record<string, unknown> }) => {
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
