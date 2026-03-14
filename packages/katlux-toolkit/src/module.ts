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
			path: resolve('./runtime/components'),
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		})

		// 2. Auto-import composables
		addImportsDir(resolve('./runtime/composables'))

		// 3. Register plugins
		addPlugin(resolve('./runtime/plugins/registerDirectives'))
		addPlugin(resolve('./runtime/plugins/PresetPlugin'))

		// 4. Add aliases for easier internal imports
		nuxt.options.alias['#toolkit'] = resolve('./runtime')

		// 5. Inject TypeScript compilerOptions into the generated tsconfig.json 
		// so users don't have to manually configure 'allowArbitraryExtensions'
		nuxt.hook('prepare:types', (options) => {
			options.tsConfig.compilerOptions = options.tsConfig.compilerOptions || {}
			options.tsConfig.compilerOptions.allowArbitraryExtensions = true
		})
	}
})
