/**
 * nuxtAppCompat.ts — Backwards-compatibility wrapper mapping legacy Nuxt-named helpers
 * to the framework-agnostic hydration bridge.
 */

import {
	getSSRData,
	fetchWithSSR,
	clearSSRData,
	getAppRoute,
	getAppRouter,
	onPlatformReady,
	getPlatformApp
} from './hydration'

export function getNuxtApp(): any {
	return getPlatformApp()
}

export function getNuxtData(key: string, nuxtApp?: any): { data: { value: any } } {
	const val = getSSRData(key, nuxtApp)
	return { data: { value: val } }
}

export async function getAsyncData<T>(
	key: string,
	fetcher: () => Promise<T>,
	nuxtApp?: any
): Promise<{ data: { value: T | null } }> {
	const val = await fetchWithSSR(key, fetcher, nuxtApp)
	return { data: { value: val } }
}

export function clearNuxtDataKey(key: string, nuxtApp?: any): void {
	clearSSRData(key, nuxtApp)
}

export function onNuxtReadyCallback(cb: () => void): void {
	onPlatformReady(cb)
}

export function getRoute(): any {
	return getAppRoute()
}

export function getRouter(): any {
	return getAppRouter()
}
