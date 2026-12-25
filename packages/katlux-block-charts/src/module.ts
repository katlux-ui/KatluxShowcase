import { defineNuxtModule, createResolver, addComponentsDir } from '@nuxt/kit'
import type { ModuleOptions } from '../types'

export type { ModuleOptions }

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/block-charts',
		configKey: 'katluxCharts',
		compatibility: {
			nuxt: '^3.0.0'
		}
	},
	defaults: {},
	async setup(_options, _nuxt) {
		const resolver = createResolver(import.meta.url)

		// Add components directory
		addComponentsDir({
			path: resolver.resolve('./runtime/components'),
			pathPrefix: false,
			prefix: '',
			extensions: ['vue'],
			ignore: ['**/*.spec.*', '**/*.test.*'],
			global: true
		})
	}
})
