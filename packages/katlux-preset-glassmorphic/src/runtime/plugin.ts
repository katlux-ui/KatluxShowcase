import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'
import { glassmorphicComponentLoaders } from './loaders'

export default defineNuxtPlugin(() => {
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('glassmorphic', glassmorphicComponentLoaders)
	}
})
