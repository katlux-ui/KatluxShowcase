/**
 * nuxtAppCompat.server.ts — Server-side environment compatibility.
 * Signatures match nuxtAppCompat.ts exactly.
 */

export function getNuxtApp(): any {
	return null
}

export function getNuxtData(key: string, nuxtApp?: any): { data: { value: any } } {
	const val = nuxtApp?.payload?.data?.[key] ?? null
	return { data: { value: val } }
}

export async function getAsyncData<T>(
	key: string,
	fetcher: () => Promise<T>,
	nuxtApp?: any
): Promise<{ data: { value: T | null } }> {
	if (nuxtApp?.payload?.data?.[key] !== undefined) {
		return { data: { value: nuxtApp.payload.data[key] } }
	}
	try {
		const res = await fetcher()
		if (nuxtApp?.payload?.data) {
			nuxtApp.payload.data[key] = res
		}
		return { data: { value: res } }
	} catch {
		return { data: { value: null } }
	}
}

export function clearNuxtDataKey(key: string, nuxtApp?: any): void {
	if (nuxtApp?.payload?.data) {
		delete nuxtApp.payload.data[key]
	}
}

export function onNuxtReadyCallback(cb: () => void): void {
	setTimeout(cb, 0)
}

export function getRoute(): any {
	return null
}

export function getRouter(): any {
	return null
}
