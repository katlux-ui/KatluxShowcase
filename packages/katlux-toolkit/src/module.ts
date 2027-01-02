import { defineNuxtModule, addComponentsDir, addImports, addImportsDir, addServerImports, addPlugin, addPluginTemplate, addServerHandler, addTypeTemplate, createResolver, resolvePath, resolveModule } from '@nuxt/kit'
import { existsSync } from 'node:fs'
import type { ModuleOptions } from '../types'
import { PROVIDER_RUNTIME_EXPORTS, buildProvidersGlobalDts } from './shared/providerExports'
import { discoverUserPresetsDir, findUserPresetCssFiles } from './shared/presetDiscovery'
import { hashContent, syncAiReference } from './shared/aiReference'

export type { ModuleOptions } from '../types'
export { hashContent, syncAiReference }

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/toolkit',
		configKey: 'katluxToolkit'
	},
	defaults: {
		autoAiReference: false
	},
	async setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const runtimePath = resolve('./runtime')
		nuxt.options.build.transpile.push(runtimePath)
		nuxt.options.build.transpile.push('@katlux/toolkit')
		// Resolve default preset CSS/SCSS (SCSS is preferred if it exists)
		const scssPath = resolve('./runtime/presets/default/assets/scss/index.scss')
		const cssPath = resolve('./runtime/presets/default/assets/scss/index.css')
		const finalCssPath = existsSync(scssPath) ? scssPath : cssPath
		nuxt.options.css.push(finalCssPath)

		// Ensure Vite can access assets from the toolkit's runtime directory (important for linked packages)
		nuxt.hook('vite:extendConfig', (config) => {
			const mutableConfig = config as {
				server?: { fs?: { allow?: string[] } }
				ssr?: { noExternal?: string[] | string | RegExp | Array<string | RegExp> | boolean }
			}
			const server = mutableConfig.server || (mutableConfig.server = {})
			const fs = server.fs || (server.fs = {})
			const allow = fs.allow || (fs.allow = [])
			if (!allow.includes(runtimePath)) {
				allow.push(runtimePath)
			}

			// Configure SSR to include this package for asset processing
			const ssr = mutableConfig.ssr || (mutableConfig.ssr = {})
			const noExternal = ssr.noExternal || (ssr.noExternal = [])
			if (Array.isArray(noExternal) && !noExternal.includes('@katlux/toolkit')) {
				noExternal.push('@katlux/toolkit')
			}
		})

		// 1. Auto-import components
		addComponentsDir({
			path: resolve('./runtime/components'),
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		})

		// 2. Auto-import composables
		addImportsDir(resolve('./runtime/composables'))

		// 2.1 Auto-import @katlux/providers classes, ciphers, and runtime enums
		const providerRuntimeExports = [...PROVIDER_RUNTIME_EXPORTS]

		let providersImportPath = '@katlux/providers'
		try {
			providersImportPath = await resolvePath('@katlux/providers')
		} catch {
			try {
				providersImportPath = resolveModule('@katlux/providers')
			} catch { /* fall back to bare package specifier */ }
		}

		addImports(
			providerRuntimeExports.map((name) => ({
				name,
				as: name,
				from: providersImportPath
			}))
		)

		// Prevent auto-import transform from injecting imports into internal library source files
		nuxt.options.imports = (nuxt.options.imports || {}) as typeof nuxt.options.imports
		nuxt.options.imports.transform = nuxt.options.imports.transform || {}
		nuxt.options.imports.transform.exclude = nuxt.options.imports.transform.exclude || []
		nuxt.options.imports.transform.exclude.push(/[\\/]packages[\\/]katlux-providers[\\/]/)

		// 2.2 Server auto-imports for Nitro server routes
		addServerImports(
			providerRuntimeExports.map((name) => ({
				name,
				as: name,
				from: '@katlux/providers'
			}))
		)

		// 2.3 Global ambient types for @katlux/providers
		addTypeTemplate({
			filename: 'types/katlux-providers-global.d.ts',
			getContents: buildProvidersGlobalDts
		})

		// 3. Register plugins
		addPlugin(resolve('./runtime/plugins/registerDirectives'))
		addPlugin(resolve('./runtime/plugins/PresetPlugin'))
		addPlugin(resolve('./runtime/plugins/nuxtCompatPlugin'))
		addPlugin(resolve('./runtime/plugins/toastPlugin.client'))

		// 3.1 Register SSR session isolation middleware
		addServerHandler({
			handler: resolve('./runtime/server/middleware/session')
		})

		// 4. Add aliases for easier internal imports
		nuxt.options.alias['#toolkit'] = resolve('./runtime')
		nuxt.options.alias['#toolkit/*'] = resolve('./runtime/*')
		nuxt.options.alias['@katlux/toolkit/types'] = resolve('../types.ts')

		// 5. User Preset Auto-Discovery & Auto-Registration
		const userSrcDir = nuxt.options.srcDir || nuxt.options.rootDir
		const foundPresetsDir = discoverUserPresetsDir(nuxt.options.rootDir, userSrcDir)

		if (foundPresetsDir) {
			for (const candidate of findUserPresetCssFiles(foundPresetsDir)) {
				if (!nuxt.options.css.includes(candidate)) {
					nuxt.options.css.push(candidate)
				}
			}

			addPluginTemplate({
				filename: 'katlux-user-presets-plugin.mjs',
				getContents() {
					return `
import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'

export default defineNuxtPlugin(() => {
  const userPresetLoaders = import.meta.glob([
    '~/presets/**/components/*/*.vue',
    '~/app/presets/**/components/*/*.vue'
  ])

  const loadersByPreset = {}
  for (const [path, loader] of Object.entries(userPresetLoaders)) {
    const match = path.match(/presets\\/([^/]+)\\/components\\/([^/]+)\\/([^/]+)\\.vue$/)
    if (match) {
      const [, presetName, componentDir, componentFile] = match
      if (!loadersByPreset[presetName]) loadersByPreset[presetName] = {}
      loadersByPreset[presetName][\`./components/\${componentDir}/\${componentFile}.vue\`] = loader
    }
  }

  for (const [presetName, loaders] of Object.entries(loadersByPreset)) {
    registerPresetComponents(presetName, loaders)
  }
})
`
				}
			})
		}

		// 6. Inject TypeScript compilerOptions and global type references into generated tsconfig.json
		nuxt.hook('prepare:types', (options) => {
			options.tsConfig.compilerOptions = options.tsConfig.compilerOptions || {}
			options.tsConfig.compilerOptions.allowArbitraryExtensions = true
			if (!options.references.some((ref) => 'types' in ref && ref.types === '@katlux/providers/global')) {
				options.references.push({ types: '@katlux/providers/global' })
			}
			if (!options.references.some((ref) => 'path' in ref && typeof ref.path === 'string' && ref.path.includes('katlux-providers-global.d.ts'))) {
				options.references.push({ path: './types/katlux-providers-global.d.ts' })
			}
		})

		// 7. Auto-sync Katlux AI Skills in development (opt-in)
		if (nuxt.options.dev && options.autoAiReference === true) {
			try {
				const isMonorepo = existsSync(resolve(nuxt.options.rootDir, 'packages/katlux-toolkit')) ||
					existsSync(resolve(nuxt.options.rootDir, '../../packages/katlux-toolkit'))

				if (!isMonorepo) {
					syncAiReference(nuxt.options.rootDir, resolve)
				}
			} catch (e) {
				console.warn('[Katlux] Failed to auto-sync AI skills:', e)
			}
		}
	}
})
