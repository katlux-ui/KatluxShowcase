import { defineNuxtModule, addComponentsDir, addImportsDir, addPlugin, addPluginTemplate, addServerHandler, createResolver, hasNuxtModule, installModule } from '@nuxt/kit'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'

export default defineNuxtModule({
	meta: {
		name: '@katlux/toolkit',
		configKey: 'katluxToolkit'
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

		// Configure Nuxt's internal watcher to prevent ENOSPC errors on Linux
		// This handles the watcher used by Nuxt's core (auto-imports, layers, etc.)
		const sharedIgnored = [
			'**/node_modules/**',
			'**/.nuxt/**',
			'**/.output/**',
			'**/dist/**',
			'**/.git/**',
			'**/tmp/**',
			'**/.firebase/**'
		]
		nuxt.options.watchers = (nuxt.options.watchers || {}) as any
		const chokidar = nuxt.options.watchers.chokidar = nuxt.options.watchers.chokidar || {}
		const existingIgnored = chokidar.ignored ? (Array.isArray(chokidar.ignored) ? chokidar.ignored : [chokidar.ignored]) : []
		chokidar.ignored = [...new Set([...existingIgnored, ...sharedIgnored])]
		chokidar.usePolling = true
		chokidar.interval = 1000

		// Configure Nitro's watcher as well
		const nitroOptions = ((nuxt.options as any).nitro = (nuxt.options as any).nitro || {})
		const watchOptions = (nitroOptions.watchOptions = nitroOptions.watchOptions || {})
		watchOptions.usePolling = true
		watchOptions.interval = 1000
		watchOptions.ignored = sharedIgnored

		// Ensure Vite can access assets from the toolkit's runtime directory (important for linked packages)
		// and exclude node_modules from being watched to prevent ENOSPC errors
		nuxt.hook('vite:extendConfig', (config: any) => {
			const server = config.server || (config.server = {})

			// Watch configuration - Agressive exclusions and polling fallback
			// This ensures the project 'just works' on Linux without needing sudo sysctl changes
			const watch = server.watch || (server.watch = {})
			const currentIgnored = watch.ignored || []
			if (Array.isArray(currentIgnored)) {
				watch.ignored = [...new Set([...currentIgnored, ...sharedIgnored])]
			} else if (currentIgnored) {
				watch.ignored = [currentIgnored, ...sharedIgnored]
			} else {
				watch.ignored = sharedIgnored
			}

			// Use polling to avoid hitting system inotify limits on Linux
			// This is slightly more CPU intensive but much more portable
			watch.usePolling = true
			watch.interval = 1000

			const fs = server.fs || (server.fs = {})
			const allow = fs.allow || (fs.allow = [])
			if (!allow.includes(runtimePath)) {
				allow.push(runtimePath)
			}

			// Configure SSR to include this package for asset processing
			const ssr = config.ssr || (config.ssr = {})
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

		// 3. Register plugins
		addPlugin(resolve('./runtime/plugins/registerDirectives'))
		addPlugin(resolve('./runtime/plugins/PresetPlugin'))
		addPlugin(resolve('./runtime/plugins/nuxtCompatPlugin'))

		// 3.1 Register SSR session isolation middleware
		addServerHandler({
			handler: resolve('./runtime/server/middleware/session')
		})

		// 4. Add aliases for easier internal imports
		nuxt.options.alias['#toolkit'] = resolve('./runtime')
		nuxt.options.alias['#toolkit/*'] = resolve('./runtime/*')



		// 5. User Preset Auto-Discovery & Auto-Registration
		// Automatically scan for custom user presets in presets/ directory (e.g. app/presets/* or presets/*)
		const userSrcDir = nuxt.options.srcDir || nuxt.options.rootDir
		const possiblePresetsDirs = [
			resolve(userSrcDir, 'presets'),
			resolve(nuxt.options.rootDir, 'presets')
		]

		let foundPresetsDir: string | null = null
		for (const pDir of possiblePresetsDirs) {
			if (existsSync(pDir)) {
				foundPresetsDir = pDir
				break
			}
		}

		if (foundPresetsDir) {
			// Auto-inject CSS variables for any user preset (e.g. presets/<preset-name>/assets/css-variables.css or scss)
			const fs = createRequire(import.meta.url)('fs')
			try {
				const presets = fs.readdirSync(foundPresetsDir, { withFileTypes: true })
				for (const presetItem of presets) {
					if (presetItem.isDirectory()) {
						const presetName = presetItem.name
						const cssCandidates = [
							resolve(foundPresetsDir, presetName, 'assets/css-variables.css'),
							resolve(foundPresetsDir, presetName, 'assets/css-variables.scss'),
							resolve(foundPresetsDir, presetName, 'assets/scss/index.scss'),
							resolve(foundPresetsDir, presetName, 'assets/scss/index.css')
						]
						for (const candidate of cssCandidates) {
							if (existsSync(candidate) && !nuxt.options.css.includes(candidate)) {
								nuxt.options.css.push(candidate)
								break
							}
						}
					}
				}
			} catch (e) {
				console.warn('[Katlux] Failed to auto-scan user presets directory:', e)
			}

			// Automatically register user preset components via dynamic plugin template
			addPluginTemplate({
				filename: 'katlux-user-presets-plugin.mjs',
				getContents() {
					return `
import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#imports'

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

		// 6. Inject TypeScript compilerOptions into the generated tsconfig.json 
		// so users don't have to manually configure 'allowArbitraryExtensions'
		nuxt.hook('prepare:types', (options) => {
			options.tsConfig.compilerOptions = options.tsConfig.compilerOptions || {}
			options.tsConfig.compilerOptions.allowArbitraryExtensions = true
		})
	}
})
