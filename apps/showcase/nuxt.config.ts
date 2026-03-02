// https://nuxt.com/docs/api/configuration/nuxt-config
import svgLoader from 'vite-svg-loader'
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

	devtools: { enabled: true },
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-modern',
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
		plugins: [svgLoader()],
		resolve: {
			alias: {
				// Point providers to source — Vite transpiles it live, no rebuild needed
				'@katlux/providers': resolve(__dirname, '../packages/katlux-providers/src/index.ts')
			}
		}
	},
	nitro: {
		compressPublicAssets: {
			gzip: true,
			brotli: true, // Also enable Brotli for even better compression
		},
	},
	runtimeConfig: {
		public: {
			katluxToolkit: {
				template: 'default',
				templatesDir: '~/templates',
			},
		},
	},
})