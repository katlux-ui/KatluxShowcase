/**
 * nuxtAppCompat.ts
 *
 * Safe wrapper for Nuxt composables used by data providers.
 *
 * Composables like useNuxtData / useAsyncData / clearNuxtData require an active
 * Nuxt instance context. When called from async provider methods they are outside
 * the synchronous Vue setup() context. The fix: accept the nuxtApp instance and
 * use nuxtApp.runWithContext() so Nuxt treats the call as if it's inside setup().
 */
import {
	useNuxtApp,
	useNuxtData,
	useAsyncData,
	clearNuxtData,
	onNuxtReady,
	useRoute,
	useRouter
} from '#app'

export function getNuxtApp(): any {
	try {
		return useNuxtApp()
	} catch {
		return null
	}
}

/**
 * Read SSR payload data for a given key.
 * Must be called via runWithContext when outside setup().
 */
export function getNuxtData(key: string, nuxtApp?: any): { data: { value: any } } {
	if (nuxtApp?.runWithContext) {
		return nuxtApp.runWithContext(() => useNuxtData(key))
	}
	return useNuxtData(key)
}

/**
 * Fetch or reuse data with Nuxt's caching layer.
 * Must be called via runWithContext when outside setup().
 */
export async function getAsyncData<T>(
	key: string,
	fetcher: () => Promise<T>,
	nuxtApp?: any
): Promise<{ data: { value: T | null } }> {
	if (nuxtApp?.runWithContext) {
		return (nuxtApp.runWithContext(() => useAsyncData<T>(key, fetcher))) as any
	}
	return (useAsyncData<T>(key, fetcher)) as any
}

/**
 * Clear Nuxt's internal SSR payload cache for a key.
 */
export function clearNuxtDataKey(key: string, nuxtApp?: any): void {
	if (nuxtApp?.runWithContext) {
		nuxtApp.runWithContext(() => clearNuxtData(key))
	} else {
		clearNuxtData(key)
	}
}

/**
 * Register a callback to run after Nuxt hydration is complete.
 */
export function onNuxtReadyCallback(cb: () => void): void {
	onNuxtReady(cb)
}

export function getRoute(): any {
	try {
		return useRoute()
	} catch {
		return null
	}
}

export function getRouter(): any {
	try {
		return useRouter()
	} catch {
		return null
	}
}
