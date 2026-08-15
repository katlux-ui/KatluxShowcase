// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export default defineNuxtConfig({
	compatibilityDate: '2025-05-15',
	components: [
		{
			path: '~/templates',
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		},
		{
			path: '~/components',
			extensions: ['vue'],
			global: true
		},
	],
	devServer: {
		host: '0.0.0.0'
	},
	devtools: { enabled: true },
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-modern',
		fileURLToPath(new URL('../../packages/katlux-preset-dark/src/module.ts', import.meta.url)),
		'@katlux/block-ecommerce',
		'@katlux/block-charts',
		'@nuxt/eslint',
		'@nuxt/fonts',
		'@nuxt/icon',
		'@nuxtjs/google-fonts',
		'@pinia/nuxt',
	],
	// Optional: Pinia module configuration
	pinia: {
		// Allows stores to be used in server-side functions outside of setup()
		storesDirs: ['./stores/**']
	},
	build: {
		transpile: ['@katlux/providers']
	},
	vite: {
		plugins: []
	},
	// Top-level alias is respected by both Vite (client) and Nitro (server)
	alias: process.env.NODE_ENV === 'production' ? {} : {
		'@katlux/providers/nuxtAppCompat': fileURLToPath(new URL('../../packages/katlux-providers/services/nuxtAppCompat.ts', import.meta.url)),
		'@katlux/providers': fileURLToPath(new URL('../../packages/katlux-providers/src/index.ts', import.meta.url)),
		'@katlux/preset-dark': fileURLToPath(new URL('../../packages/katlux-preset-dark/src/module.ts', import.meta.url)),
		'@katlux/toolkit/utils/PresetResolver': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/utils/PresetResolver.ts', import.meta.url)),
		'@katlux/toolkit/composables/useFilterLogic': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/composables/useFilterLogic.ts', import.meta.url)),
		'@katlux/toolkit/composables/useSortLogic': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/composables/useSortLogic.ts', import.meta.url)),
		'@katlux/toolkit/components': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/components', import.meta.url)),
		'@katlux/toolkit/composables': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/composables', import.meta.url)),
		'@katlux/toolkit/utils': fileURLToPath(new URL('../../packages/katlux-toolkit/src/runtime/utils', import.meta.url)),
	},
	nitro: {
		compressPublicAssets: {
			gzip: true,
			brotli: true,
		},
		// Bundle the AI reference guide into the server output so it's accessible
		// in production deployments via useStorage('assets:ai-reference')
		serverAssets: [
			{
				baseName: 'ai-reference',
				dir: fileURLToPath(new URL('../../.agents/skills', import.meta.url)),
			},
		],
		// Alias nuxtAppCompat to its server stub in the Nitro (server) bundle.
		// This prevents the '#app' static import in nuxtAppCompat.ts from
		// reaching the server build. The client Vite build uses the real file.
		alias: {
			'@katlux/providers/nuxtAppCompat': fileURLToPath(new URL('../../packages/katlux-providers/services/nuxtAppCompat.server', import.meta.url)),
		},
		watchOptions: {
			ignored: [
				'**/node_modules/**',
				'**/.nuxt/**',
				'**/.output/**',
				'**/dist/**',
				'**/.git/**',
				'**/tmp/**',
				'**/.firebase/**'
			],
			usePolling: true,
			interval: 1000
		}
	},
	runtimeConfig: {
		public: {
			katluxToolkit: {
				template: 'default',
				templatesDir: '~/templates',
			},
		},
	},
	watchers: {
		chokidar: {
			ignored: [
				'**/node_modules/**',
				'**/.nuxt/**',
				'**/.output/**',
				'**/dist/**',
				'**/.git/**',
				'**/tmp/**',
				'**/.firebase/**'
			],
			usePolling: true,
			interval: 1000
		}
	}
})