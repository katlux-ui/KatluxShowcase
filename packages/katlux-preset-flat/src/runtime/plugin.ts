import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'

export default defineNuxtPlugin(() => {
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('flat', {})
	}
})
