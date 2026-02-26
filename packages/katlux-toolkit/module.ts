import { defineNuxtModule, addComponentsDir, addImportsDir, addPlugin, createResolver } from '@nuxt/kit'

export default defineNuxtModule({
	meta: {
		name: '@katlux/toolkit',
		configKey: 'katluxToolkit'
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

		// 2. Auto-import composables
		addImportsDir(resolve('./composables'))

		// 3. Register plugins
		addPlugin(resolve('./plugins/registerDirectives.ts'))
		addPlugin(resolve('./plugins/TemplatePlugin.ts'))
	}
})
