import { defineNuxtPlugin } from '#app'
// @ts-ignore: Auto-exported by toolkit Nuxt module in runtime
import { registerPresetComponents } from '#imports'

export default defineNuxtPlugin(() => {
	// Dark mode preset cleanly reuses base components and relies entirely on CSS custom properties!
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('dark', {})
	}
})
