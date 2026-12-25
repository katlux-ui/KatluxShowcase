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

	const globals = globalThis as unknown as IKatluxContextGlobals

	// 1. Try global useRequestEvent (bridged by nuxtCompatPlugin)
	try {
		const getReqEvent = globals.useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) {
				return { event: evt }
			}
		}
	} catch { /* ignore when ambient useRequestEvent is unavailable */ }

	// 2. Try useNuxtApp ssrContext
	try {
		const getNuxtApp = globals.useNuxtApp
		if (typeof getNuxtApp === 'function') {
			const app = getNuxtApp()
			if (app?.ssrContext?.event) {
				return { event: app.ssrContext.event }
			}
		}
	} catch { /* ignore when ambient useNuxtApp is unavailable */ }

	// 3. Try global Nitro / H3 event
	try {
		const nitroEvent = globals.__katlux_event || globals.__h3_event
		if (nitroEvent) {
			return { event: nitroEvent }
		}
	} catch { /* ignore when global Nitro/H3 event is unavailable */ }

	// 4. Try AsyncLocalStorage event getter
	try {
		const getAlsEvent = globals.__katlux_get_event
		if (typeof getAlsEvent === 'function') {
			const alsEvent = getAlsEvent()
			if (alsEvent) {
				return { event: alsEvent }
			}
		}
	} catch { /* ignore when ALS event getter is unavailable */ }

	return null
}
