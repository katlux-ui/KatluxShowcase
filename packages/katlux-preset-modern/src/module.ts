import { defineNuxtModule, addComponentsDir, createResolver, installModule, addPlugin } from '@nuxt/kit'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import type { ModuleOptions } from '../types'

export type { ModuleOptions }

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/preset-modern',
		configKey: 'katluxTemplateModern'
	},
	async setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const _require = createRequire(import.meta.url)

		// 0. Auto-install the base toolkit dependency!
		await installModule('@katlux/toolkit')

		// 1. Register local components via Nuxt Plugin (prevents tree-shaking and dynamically integrates with toolkit)
		addPlugin(resolve('./runtime/plugin'))

		// 2. Keep Auto-import for standard Nuxt discovery
		addComponentsDir({
			path: resolve('./runtime/components'),
			prefix: 'PresetModern',
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		})

		// 2. Inject SCSS variables globally via Vite
		nuxt.options.vite.css = nuxt.options.vite.css || {}
		nuxt.options.vite.css.preprocessorOptions = nuxt.options.vite.css.preprocessorOptions || {}
		nuxt.options.vite.css.preprocessorOptions.scss = nuxt.options.vite.css.preprocessorOptions.scss || {}

		const currentAdditionalData = nuxt.options.vite.css.preprocessorOptions.scss.additionalData || ''

		const toolkitPkgJson = _require.resolve('@katlux/toolkit/package.json')
		const toolkitPkgDir = toolkitPkgJson.replace(/[\\/]package\.json$/, '')

		// Correctly detect if we specify src or dist based on what actually exists in the package (especially important for published vs monorepo)
		const toolkitRuntimeDir = (nuxt.options.dev && existsSync(toolkitPkgDir + '/src/runtime'))
			? toolkitPkgDir + '/src/runtime'
			: toolkitPkgDir + '/dist/runtime'

		const mixinsScssPath = toolkitRuntimeDir + '/presets/default/assets/scss/mixins.scss'
		const mixinsCssPath = toolkitRuntimeDir + '/presets/default/assets/scss/mixins.css'
		const toolkitMixinsPath = existsSync(mixinsScssPath) ? mixinsScssPath : mixinsCssPath
		const toolkitScss = `@use "${toolkitMixinsPath}" as *;`

		// Ensure Vite can access toolkit assets when used via this preset
		nuxt.hook('vite:extendConfig', (config) => {
			const mutableConfig = config as { server?: { fs?: { allow?: string[] } } }
			const server = mutableConfig.server || (mutableConfig.server = {})
			const fs = server.fs || (server.fs = {})
			const allow = fs.allow || (fs.allow = [])
			if (!allow.includes(toolkitRuntimeDir)) {
				allow.push(toolkitRuntimeDir)
			}
		})

		// Register the preset's main CSS globally (so variables and styles exist once)
		const presetScssPath = resolve('./runtime/assets/scss/index.scss')
		const presetCssPath = resolve('./runtime/assets/scss/index.css')
		const actualPresetPath = existsSync(presetScssPath) ? presetScssPath : presetCssPath
		nuxt.options.css.push(actualPresetPath)

		// Inject only the toolkit mixins into every SCSS file
		nuxt.options.vite.css.preprocessorOptions.scss.additionalData = `${toolkitScss}\n${currentAdditionalData}`
	}
})
