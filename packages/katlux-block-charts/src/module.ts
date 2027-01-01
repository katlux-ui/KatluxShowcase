import { defineNuxtModule, createResolver, addComponentsDir } from '@nuxt/kit'
import type { ModuleOptions } from '../types'

export type {
	ModuleOptions,
	KChartBaseProps,
	KChartXYProps,
	KAreaChartProps,
	KLineChartProps,
	KScatterChartProps,
	KBarChartProps,
	KHeatMapProps,
	KPieChartProps,
	KChartPointEmits,
	KChartInteractiveEmits,
	KChartExposedMethods,
	KChartZoomableExposedMethods
} from '../types'

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/block-charts',
		configKey: 'katluxCharts',
		compatibility: {
			nuxt: '^3.0.0'
		}
	},
	defaults: {},
	async setup(_options, nuxt) {
		const { resolve } = createResolver(import.meta.url)

		nuxt.options.alias['#block-charts'] = resolve('./runtime')
		nuxt.options.alias['#block-charts/*'] = resolve('./runtime/*')
		nuxt.options.alias['@katlux/block-charts/types'] = resolve('../types.ts')

		// Register only *.global.vue preset-aware wrappers (default *.vue files remain fallback targets)
		addComponentsDir({
			path: resolve('./runtime/components'),
			pathPrefix: false,
			prefix: '',
			pattern: '**/*.global.vue',
			extensions: ['vue'],
			ignore: ['**/*.spec.*', '**/*.test.*'],
			global: true
		})
	}
})
