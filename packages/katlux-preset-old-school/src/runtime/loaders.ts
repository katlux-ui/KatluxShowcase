import type { PresetComponentEntry } from '@katlux/toolkit/types'

/**
 * Shared component loader map for `@katlux/preset-old-school`, used by both the Nuxt plugin
 * and the standalone Vue 3 preset entry.
 */
export const oldSchoolComponentLoaders: Record<string, PresetComponentEntry> = {
	'./components/KTabs/KTabs.vue': () => import('./components/KTabs/KTabs.vue'),
	'./components/KModal/KModal.vue': () => import('./components/KModal/KModal.vue')
}
