import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'

export default defineNuxtPlugin(() => {
	// Dark mode preset cleanly reuses base components and relies entirely on CSS custom properties!
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('dark', {})
	}
})
