import { defineNuxtModule, addComponentsDir, createResolver, installModule, addPlugin } from '@nuxt/kit'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import type { ModuleOptions } from '../types'

export type { ModuleOptions }

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/preset-dark',
		configKey: 'katluxTemplateDark'
	},
	async setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const _require = createRequire(import.meta.url)

		// 0. Auto-install the base toolkit dependency
		await installModule('@katlux/toolkit')

		// 1. Register local components via Nuxt Plugin
		addPlugin(resolve('./runtime/plugin'))

		// 2. Auto-import components if custom components exist
		const componentsPath = resolve('./runtime/components')
		if (existsSync(componentsPath)) {
			addComponentsDir({
				path: componentsPath,
				prefix: 'PresetDark',
				pathPrefix: false,
				extensions: ['vue'],
				global: true
			})
		}

		// 3. Inject SCSS variables globally via Vite
		nuxt.options.vite.css = nuxt.options.vite.css || {}
		nuxt.options.vite.css.preprocessorOptions = nuxt.options.vite.css.preprocessorOptions || {}
		nuxt.options.vite.css.preprocessorOptions.scss = nuxt.options.vite.css.preprocessorOptions.scss || {}

		const currentAdditionalData = nuxt.options.vite.css.preprocessorOptions.scss.additionalData || ''

		const toolkitPkgJson = _require.resolve('@katlux/toolkit/package.json')
		const toolkitPkgDir = toolkitPkgJson.replace(/[\\/]package\.json$/, '')

		const toolkitRuntimeDir = (nuxt.options.dev && existsSync(toolkitPkgDir + '/src/runtime'))
			? toolkitPkgDir + '/src/runtime'
			: toolkitPkgDir + '/dist/runtime'

		const mixinsScssPath = toolkitRuntimeDir + '/presets/default/assets/scss/mixins.scss'
		const mixinsCssPath = toolkitRuntimeDir + '/presets/default/assets/scss/mixins.css'
		const toolkitMixinsPath = existsSync(mixinsScssPath) ? mixinsScssPath : mixinsCssPath
		const toolkitScss = `@use "${toolkitMixinsPath}" as *;`

		nuxt.hook('vite:extendConfig', (config) => {
			const mutableConfig = config as { server?: { fs?: { allow?: string[] } } }
			const server = mutableConfig.server || (mutableConfig.server = {})
			const fs = server.fs || (server.fs = {})
			const allow = fs.allow || (fs.allow = [])
			if (!allow.includes(toolkitRuntimeDir)) {
				allow.push(toolkitRuntimeDir)
			}
		})

		// Register preset CSS globally
		const presetScssPath = resolve('./runtime/assets/scss/index.scss')
		const presetCssPath = resolve('./runtime/assets/scss/index.css')
		const actualPresetPath = existsSync(presetScssPath) ? presetScssPath : presetCssPath
		nuxt.options.css.push(actualPresetPath)

		nuxt.options.vite.css.preprocessorOptions.scss.additionalData = `${toolkitScss}\n${currentAdditionalData}`
	}
})
