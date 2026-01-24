// https://nuxt.com/docs/api/configuration/nuxt-config
import svgLoader from 'vite-svg-loader'
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
	compatibilityDate: '2025-05-15',
	components: [
		{
			path: '~/modules/nui-toolkit/components',
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		},
		{
			path: '~/modules/nui-template-modern',
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		},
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
	alias: {
		'@nui/providers': fileURLToPath(new URL('./modules/nui-providers', import.meta.url)),
		'@nui/toolkit': fileURLToPath(new URL('./modules/nui-toolkit', import.meta.url)),
		'@nui/template-modern': fileURLToPath(new URL('./modules/nui-template-modern', import.meta.url)),
	},
	plugins: [
		'~/modules/nui-toolkit/plugins/registerDirectives.ts',
		'~/modules/nui-toolkit/plugins/TemplatePlugin.ts',
	],
	devtools: { enabled: true },
	modules: [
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
	vite: {
		plugins: [svgLoader()],
		css: {
			preprocessorOptions: {
				scss: {
					additionalData: `
		  @use "@/assets/scss/index.scss" as *;
		  `,
				},
			},
		},
	},
	nitro: {
		compressPublicAssets: {
			gzip: true,
			brotli: true, // Also enable Brotli for even better compression
		},
	},
	runtimeConfig: {
		public: {
			nuitoolkit: {
				template: 'default',
				templatesDir: '~/templates',
			},
		},
	},
})