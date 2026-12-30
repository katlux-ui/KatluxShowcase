import { defineNuxtPlugin, useNuxtApp, useAsyncData, useNuxtData, clearNuxtData, useRoute, useRouter, onNuxtReady, useRequestEvent } from '#app'
import * as nuxtAppModule from '#app'
import { setHydrationAdapter, RequestProvider } from '@katlux/providers'
import type { IKatluxCompatGlobals, IKatluxRuntimeBridge, TUseRequestHeaders } from '@katlux/toolkit/types'
import { NuxtHydrationAdapter } from '../hydration/NuxtHydrationAdapter'
import { setKatluxBridge } from '../composables/useKatluxContext'

const _useRequestHeaders = (nuxtAppModule as Record<string, unknown>).useRequestHeaders as TUseRequestHeaders | undefined

/**
 * nuxtCompatPlugin
 *
 * Configures the NuxtHydrationAdapter on @katlux/providers and bridges
 * Nuxt 3 composables for platform integration.
 */
export default defineNuxtPlugin((_nuxtApp) => {
	setHydrationAdapter(new NuxtHydrationAdapter())
	setKatluxBridge({
		useNuxtApp: useNuxtApp as unknown as IKatluxRuntimeBridge['useNuxtApp']
	})

	RequestProvider.setContextResolver(() => {
		try {
			const evt = typeof useRequestEvent === 'function' ? useRequestEvent() : null
			if (evt) return { event: evt }
			const reqHeaders = typeof _useRequestHeaders === 'function' ? _useRequestHeaders(['cookie']) : null
			if (reqHeaders?.cookie) return { headers: reqHeaders, isServer: true }
		} catch { /* ignore when outside active Nuxt request event */ }
		return null
	})

	const _global = globalThis as unknown as IKatluxCompatGlobals
	_global.useNuxtApp = useNuxtApp
	_global.useAsyncData = useAsyncData
	_global.useNuxtData = useNuxtData
	_global.clearNuxtData = clearNuxtData
	_global.useRoute = useRoute
	_global.useRouter = useRouter
	_global.onNuxtReady = onNuxtReady
	_global.useRequestEvent = useRequestEvent
	if (typeof _useRequestHeaders === 'function') {
		_global.useRequestHeaders = _useRequestHeaders
	}
})
