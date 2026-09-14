import { defineNuxtPlugin, useNuxtApp, useAsyncData, useNuxtData, clearNuxtData, useRoute, useRouter, onNuxtReady, useRequestEvent } from '#app'
import { setHydrationAdapter } from '@katlux/providers'
import { NuxtHydrationAdapter } from '../hydration/NuxtHydrationAdapter'

/**
 * nuxtCompatPlugin
 *
 * Configures the NuxtHydrationAdapter on @katlux/providers and bridges
 * Nuxt 3 composables for platform integration.
 */
export default defineNuxtPlugin((nuxtApp) => {
	setHydrationAdapter(new NuxtHydrationAdapter())

	const _global = globalThis as any
	_global.__KATLUX_APP__ = nuxtApp
	_global.useNuxtApp = useNuxtApp
	_global.useAsyncData = useAsyncData
	_global.useNuxtData = useNuxtData
	_global.clearNuxtData = clearNuxtData
	_global.useRoute = useRoute
	_global.useRouter = useRouter
	_global.onNuxtReady = onNuxtReady
	_global.useRequestEvent = useRequestEvent
})
