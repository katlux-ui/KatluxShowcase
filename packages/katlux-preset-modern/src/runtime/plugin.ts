import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'
import { modernComponentLoaders } from './loaders'

export default defineNuxtPlugin(() => {
	// Register explicit preset component loaders to the shared toolkit registry
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('modern', modernComponentLoaders)
	} else {
		console.warn('Katlux preset-modern: registerPresetComponents not found in imports. Ensure @katlux/toolkit is installed and loaded.')
	}
})
