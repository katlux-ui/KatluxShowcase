import { defineNuxtModule, addComponentsDir, createResolver } from '@nuxt/kit'

export default defineNuxtModule({
	meta: {
		name: '@katlux/preset-modern',
		configKey: 'katluxTemplateModern'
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

		// 2. Inject SCSS variables globally via Vite
		nuxt.options.vite.css = nuxt.options.vite.css || {}
		nuxt.options.vite.css.preprocessorOptions = nuxt.options.vite.css.preprocessorOptions || {}
		nuxt.options.vite.css.preprocessorOptions.scss = nuxt.options.vite.css.preprocessorOptions.scss || {}

		const currentAdditionalData = nuxt.options.vite.css.preprocessorOptions.scss.additionalData || ''

		// The preset needs to inject the toolkit base SCSS (for mixins) AND its own overrides
		const toolkitScss = `@use "@katlux/toolkit/dist/runtime/presets/default/assets/scss/index.css" as *;`
		const presetScssImport = `@use "${resolve('./runtime/assets/scss/index.css')}" as *;`

		nuxt.options.vite.css.preprocessorOptions.scss.additionalData = `${toolkitScss}\n${presetScssImport}\n${currentAdditionalData}`
	}
})
