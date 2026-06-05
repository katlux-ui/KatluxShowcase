import { defineNuxtModule, addComponentsDir, addImportsDir, addPlugin, createResolver } from '@nuxt/kit'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'

export default defineNuxtModule({
	meta: {
		name: '@katlux/toolkit',
		configKey: 'katluxToolkit'
	},
	setup(options, nuxt) {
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
		nuxt.options.watchers = nuxt.options.watchers || {}
		const chokidar = nuxt.options.watchers.chokidar = nuxt.options.watchers.chokidar || {}
		const existingIgnored = chokidar.ignored ? (Array.isArray(chokidar.ignored) ? chokidar.ignored : [chokidar.ignored]) : []
		chokidar.ignored = [...new Set([...existingIgnored, ...sharedIgnored])]
		chokidar.usePolling = true
		chokidar.interval = 1000

		// Configure Nitro's watcher as well
		nuxt.options.nitro = nuxt.options.nitro || {}
		const watchOptions = nuxt.options.nitro.watchOptions = nuxt.options.nitro.watchOptions || {}
		watchOptions.usePolling = true
		watchOptions.interval = 1000
		watchOptions.ignored = sharedIgnored

		// Auto-alias @katlux/providers' nuxtAppCompat for the Nitro (server) bundle.
		// The client-side nuxtAppCompat.mjs imports from '#app' (Nuxt composables),
		// which Nitro's impound plugin rightfully blocks in server runtime.
		// We swap it with the server stub (no-op functions) automatically.
		try {
			const _require = createRequire(import.meta.url)
			const clientPath = _require.resolve('@katlux/providers/dist/nuxtAppCompat.mjs')
			const serverPath = clientPath.replace('nuxtAppCompat.mjs', 'nuxtAppCompat.server.mjs')
			if (existsSync(serverPath)) {
				const nitroAlias = nuxt.options.nitro.alias = nuxt.options.nitro.alias || {}
				nitroAlias[clientPath] = serverPath
			}
		} catch {
			// @katlux/providers not installed — skip
		}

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
