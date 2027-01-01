import type { PresetComponentEntry } from '@katlux/toolkit/types'

/**
 * Shared component loader map for `@katlux/preset-glassmorphic`, used by both the Nuxt plugin
 * and the standalone Vue 3 preset entry.
 */
export const glassmorphicComponentLoaders: Record<string, PresetComponentEntry> = {
	'./components/KTabs/KTabs.vue': () => import('./components/KTabs/KTabs.vue'),
	'./components/KProductList/KProductList.vue': () => import('./components/KProductList/KProductList.vue')
}
