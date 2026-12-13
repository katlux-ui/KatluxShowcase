import type { IKatluxContextGlobals } from '@katlux/toolkit/types'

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
export function useKatluxContext(): { event: unknown } | null {
	// If running on client, context is not required for SSR isolation
	const isClient = typeof window !== 'undefined' && !(import.meta as { server?: boolean })?.server
	if (isClient) {
		return null
	}

	try {
		const globals = globalThis as unknown as IKatluxContextGlobals
		// 1. Try global useRequestEvent (bridged by nuxtCompatPlugin)
		const getReqEvent = globals.useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) {
				return { event: evt }
			}
		}

		// 2. Try useNuxtApp ssrContext
		const getNuxtApp = globals.useNuxtApp
		if (typeof getNuxtApp === 'function') {
			const app = getNuxtApp()
			if (app?.ssrContext?.event) {
				return { event: app.ssrContext.event }
			}
		}
	} catch {
		// Non-fatal if called outside of Nuxt / H3 context
	}

	return null
}
