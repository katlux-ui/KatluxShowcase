import { defineNuxtModule, addComponentsDir, createResolver } from '@nuxt/kit'

export default defineNuxtModule({
	meta: {
		name: '@katlux/template-modern',
		configKey: 'katluxTemplateModern'
	},
	setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)

		// 1. Auto-import components
		addComponentsDir({
			path: resolve('./components'),
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		})
	}
})
