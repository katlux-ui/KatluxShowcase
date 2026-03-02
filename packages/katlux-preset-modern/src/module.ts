import { defineNuxtModule, addComponentsDir, createResolver } from '@nuxt/kit'
import { createRequire } from 'node:module'

export default defineNuxtModule({
	meta: {
		name: '@katlux/preset-modern',
		configKey: 'katluxTemplateModern'
	},
	setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const _require = createRequire(import.meta.url)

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

		// Resolve toolkit SCSS: resolve main entry, strip dist suffix to get package root
		const toolkitMain = _require.resolve('@katlux/toolkit')
		const toolkitPkgDir = toolkitMain.replace(/[\\/]dist[\\/]module\.(m|c)?js$/, '')
		const toolkitScssPath = `${toolkitPkgDir}/dist/runtime/presets/default/assets/scss/index.css`
		const toolkitScss = `@use "${toolkitScssPath}" as *;`
		const presetScssImport = `@use "${resolve('./runtime/assets/scss/index.css')}" as *;`

		nuxt.options.vite.css.preprocessorOptions.scss.additionalData = `${toolkitScss}\n${presetScssImport}\n${currentAdditionalData}`
	}
})
