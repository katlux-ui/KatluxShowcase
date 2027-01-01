import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'
import { oldSchoolComponentLoaders } from './loaders'

export default defineNuxtPlugin(() => {
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('old-school', oldSchoolComponentLoaders)
	}
})
