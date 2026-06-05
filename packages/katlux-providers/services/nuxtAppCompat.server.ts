/**
 * nuxtAppCompat.server.ts — Server-side no-op stubs.
 * Signatures must match nuxtAppCompat.ts exactly.
 */

export function getNuxtApp(): any {
	return null
}

export function getNuxtData(_key: string, _nuxtApp?: any): { data: { value: any } } {
	return { data: { value: null } }
}

export async function getAsyncData<T>(
	_key: string,
	_fetcher: () => Promise<T>,
	_nuxtApp?: any
): Promise<{ data: { value: T | null } }> {
	return { data: { value: null } }
}

export function clearNuxtDataKey(_key: string, _nuxtApp?: any): void {
	// No-op on server
}

export function onNuxtReadyCallback(_cb: () => void): void {
	// No-op on server
}

export function getRoute(): any {
	return null
}

export function getRouter(): any {
	return null
}
