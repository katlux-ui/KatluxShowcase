// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { visualizer } from 'rollup-plugin-visualizer'

export default defineNuxtConfig({
	compatibilityDate: '2025-05-15',
	app: {
		head: {
			title: 'Katlux UI Showcase',
			meta: [
				{ name: 'description', content: 'Enterprise UI toolkit for Nuxt 3 tailored for AI-assisted engineering.' },
				{ name: 'theme-color', content: '#09090b' },
			],
			link: [
				{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
				{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
				{ rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
				{ rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
				{ rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
				{ rel: 'manifest', href: '/site.webmanifest' },
			],
		},
	},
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
	routeRules: {
		'/': { swr: 3600 },
		'/components/**': { swr: 3600 },
		'/docs/**': { swr: 3600 },
		'/api/charts/**': { cache: { maxAge: 3600, swr: true } },
		'/ai-reference/**': { cache: { maxAge: 300, swr: true } },
		...(process.env.NODE_ENV === 'production' ? {
			'/api/debug/**': { redirect: { to: '/404', statusCode: 404 } }
		} : {})
	},
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-modern',
		'@katlux/preset-dark',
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
	imports: {
		dirs: ['config'],
		transform: {
			exclude: [/[\\/]packages[\\/]katlux-providers[\\/]/]
		}
	},
	vite: {
		plugins: [
			...(process.env.ANALYZE === 'true' ? [
				visualizer({
					filename: resolve(__dirname, '../../bundle-report.html'),
					title: 'Katlux Showcase Bundle Analysis',
					gzipSize: true,
					brotliSize: true,
					template: 'treemap',
					open: false
				})
			] : [])
		]
	},
	// Top-level alias is respected by both Vite (client) and Nitro (server)
	alias: process.env.NODE_ENV === 'production' ? {} : {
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
		cloudflare: {
			pages: {
				routes: {
					exclude: [
						'/_nuxt/*',
						'/favicon.ico',
						'/favicon.svg',
						'/favicon-*.png',
						'/apple-touch-icon.png',
						'/android-chrome-*.png',
						'/site.webmanifest',
						'/robots.txt',
					],
				},
			},
		},
		// Bundle AI skill files into the server output so they are accessible
		// in production deployments via useStorage('assets:ai-reference')
		serverAssets: [
			{
				baseName: 'ai-reference',
				dir: fileURLToPath(new URL('../../.agents/skills', import.meta.url)),
			},
		],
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
			usePolling: Boolean(process.env.CHOKIDAR_USEPOLLING === 'true' || process.env.USE_POLLING === 'true'),
			...(process.env.CHOKIDAR_USEPOLLING === 'true' || process.env.USE_POLLING === 'true' ? { interval: 1000 } : {})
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
			usePolling: Boolean(process.env.CHOKIDAR_USEPOLLING === 'true' || process.env.USE_POLLING === 'true'),
			...(process.env.CHOKIDAR_USEPOLLING === 'true' || process.env.USE_POLLING === 'true' ? { interval: 1000 } : {})
		}
	}
})