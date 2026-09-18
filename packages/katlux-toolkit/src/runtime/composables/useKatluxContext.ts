/**
 * useKatluxContext
 *
 * Provides request-scoped context (including the active H3 event) during SSR.
 * Pass this context to Katlux DataProviders (e.g. `new CAPIFlatServerDataProvider({ context: useKatluxContext() })`)
 * so that in-flight request deduplication and user cookie forwarding are isolated per SSR request,
 * avoiding cross-request data leaks.
 *
 * @returns An object containing `{ event }` on server when an active request event exists, or `null` on the client.
 */
export function useKatluxContext(): { event: any } | null {
	// If running on client, context is not required for SSR isolation
	const isClient = typeof window !== 'undefined' && !(import.meta as any)?.server
	if (isClient) {
		return null
	}

	try {
		// 1. Try global useRequestEvent (bridged by nuxtCompatPlugin)
		const getReqEvent = (globalThis as any).useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) {
				return { event: evt }
			}
		}

		// 2. Try global __KATLUX_APP__ ssrContext
		const app = (globalThis as any).__KATLUX_APP__ || ((globalThis as any).useNuxtApp ? (globalThis as any).useNuxtApp() : null)
		if (app?.ssrContext?.event) {
			return { event: app.ssrContext.event }
		}
	} catch {
		// Non-fatal if called outside of Nuxt / H3 context
	}

	return null
}
