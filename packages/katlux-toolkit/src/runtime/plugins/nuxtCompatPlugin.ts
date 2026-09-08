import { defineNuxtPlugin, useNuxtApp, useAsyncData, useNuxtData, clearNuxtData, useRoute, useRouter, onNuxtReady } from '#app'

/**
 * nuxtCompatPlugin
 *
 * Bridges Nuxt 3 composables to globalThis so standalone framework-agnostic libraries
 * like @katlux/providers can access Nuxt runtime features (SSR hydration, caching, routing)
 * without hard #app imports.
 */
export default defineNuxtPlugin((nuxtApp) => {
	const _global = globalThis as any
	_global.useNuxtApp = useNuxtApp
	_global.useAsyncData = useAsyncData
	_global.useNuxtData = useNuxtData
	_global.clearNuxtData = clearNuxtData
	_global.useRoute = useRoute
	_global.useRouter = useRouter
	_global.onNuxtReady = onNuxtReady
})
