import { defineNuxtModule, addComponentsDir, createResolver, installModule } from '@nuxt/kit'
import { createRequire } from 'node:module'

export default defineNuxtModule({
	meta: {
		name: '@katlux/preset-modern',
		configKey: 'katluxTemplateModern'
	},
	async setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const _require = createRequire(import.meta.url)

		// 0. Auto-install the base toolkit dependency!
		await installModule('@katlux/toolkit')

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

		// Resolve toolkit SCSS: find package root via package.json (exposed in exports)
		const toolkitPkgJson = _require.resolve('@katlux/toolkit/package.json')
		const toolkitPkgDir = toolkitPkgJson.replace(/[\\/]package\.json$/, '')

		const toolkitScssPath = nuxt.options.dev
			? `${toolkitPkgDir}/src/runtime/presets/default/assets/scss/index.scss`
			: `${toolkitPkgDir}/dist/runtime/presets/default/assets/scss/index.css`

		const presetScssPath = nuxt.options.dev
			? resolve('./runtime/assets/scss/index.scss')
			: resolve('../dist/runtime/assets/scss/index.css')

		const toolkitScss = `@use "${toolkitScssPath}" as *;`
		const presetScssImport = `@use "${presetScssPath}" as *;`

		nuxt.options.vite.css.preprocessorOptions.scss.additionalData = `${toolkitScss}\n${presetScssImport}\n${currentAdditionalData}`
	}
})
