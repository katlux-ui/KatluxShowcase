import { defineNuxtPlugin } from '#app'
// @ts-ignore: This is auto-exported by the toolkit Nuxt module in runtime
import { registerPresetComponents } from '#imports'

export default defineNuxtPlugin(() => {
	// 1. Gather all components in this preset package
	const loaders = import.meta.glob('./components/**/*.vue')

	// 2. Register them to the common global toolkit registry
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('modern', loaders)
	} else {
		console.warn('Katlux preset-modern: registerPresetComponents not found in imports. Ensure @katlux/toolkit is installed and loaded.')
	}
})
