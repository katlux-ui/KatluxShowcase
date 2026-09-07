/**
 * nuxtAppCompat.ts
 *
 * Safe, framework-agnostic wrapper for optional Nuxt composables.
 * If Nuxt is present in the runtime environment (Nuxt 3 / Vue 3 app), it calls
 * the appropriate Nuxt APIs with runWithContext safety.
 * If running in a non-Nuxt environment (pure Node.js, CLI, React, Svelte, Vanilla JS),
 * it falls back gracefully to standard JS/DOM/timeout implementations with ZERO errors.
 */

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

export function getNuxtApp(): any {
	return getGlobalNuxt()
}

/**
 * Read SSR payload data for a given key.
 * Safe in both Nuxt and non-Nuxt environments.
 */
export function getNuxtData(key: string, nuxtApp?: any): { data: { value: any } } {
	const app = nuxtApp || getGlobalNuxt()
	if (app?.runWithContext && typeof (globalThis as any).useNuxtData === 'function') {
		try {
			return app.runWithContext(() => (globalThis as any).useNuxtData(key))
		} catch {}
	}
	if (typeof (globalThis as any).useNuxtData === 'function') {
		try {
			return (globalThis as any).useNuxtData(key)
		} catch {}
	}
	const val = app?.payload?.data?.[key] ?? (typeof window !== 'undefined' ? (window as any).__NUXT__?.payload?.data?.[key] : null) ?? null
	return { data: { value: val } }
}

/**
 * Fetch or reuse data with Nuxt's caching layer if available,
 * or execute directly in non-Nuxt environments.
 */
export async function getAsyncData<T>(
	key: string,
	fetcher: () => Promise<T>,
	nuxtApp?: any
): Promise<{ data: { value: T | null } }> {
	const app = nuxtApp || getGlobalNuxt()
	if (app?.runWithContext && typeof (globalThis as any).useAsyncData === 'function') {
		try {
			return (app.runWithContext(() => (globalThis as any).useAsyncData(key, fetcher))) as any
		} catch {}
	}
	if (typeof (globalThis as any).useAsyncData === 'function') {
		try {
			return ((globalThis as any).useAsyncData(key, fetcher)) as any
		} catch {}
	}
	// Standalone fallback:
	if (app?.payload?.data?.[key] !== undefined) {
		return { data: { value: app.payload.data[key] } }
	}
	try {
		const res = await fetcher()
		if (app?.payload?.data) {
			app.payload.data[key] = res
		}
		return { data: { value: res } }
	} catch {
		return { data: { value: null } }
	}
}

/**
 * Clear Nuxt's internal SSR payload cache for a key.
 */
export function clearNuxtDataKey(key: string, nuxtApp?: any): void {
	const app = nuxtApp || getGlobalNuxt()
	if (app?.runWithContext && typeof (globalThis as any).clearNuxtData === 'function') {
		try {
			app.runWithContext(() => (globalThis as any).clearNuxtData(key))
			return
		} catch {}
	}
	if (typeof (globalThis as any).clearNuxtData === 'function') {
		try {
			(globalThis as any).clearNuxtData(key)
			return
		} catch {}
	}
	if (app?.payload?.data) {
		delete app.payload.data[key]
	}
	if (typeof window !== 'undefined' && (window as any).__NUXT__?.payload?.data) {
		delete (window as any).__NUXT__.payload.data[key]
	}
}

/**
 * Register a callback to run after Nuxt hydration is complete (or DOMContentLoaded / immediate).
 */
export function onNuxtReadyCallback(cb: () => void): void {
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

export function getRoute(): any {
	if (typeof (globalThis as any).useRoute === 'function') {
		try {
			return (globalThis as any).useRoute()
		} catch {}
	}
	return null
}

export function getRouter(): any {
	if (typeof (globalThis as any).useRouter === 'function') {
		try {
			return (globalThis as any).useRouter()
		} catch {}
	}
	return null
}
