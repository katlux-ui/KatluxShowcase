import type { IKatluxVueBlock } from '@katlux/toolkit/types'
import KAreaChart from './runtime/components/KAreaChart/KAreaChart.global.vue'
import KBarChart from './runtime/components/KBarChart/KBarChart.global.vue'
import KHeatMap from './runtime/components/KHeatMap/KHeatMap.global.vue'
import KLineChart from './runtime/components/KLineChart/KLineChart.global.vue'
import KPieChart from './runtime/components/KPieChart/KPieChart.global.vue'
import KScatterChart from './runtime/components/KScatterChart/KScatterChart.global.vue'

/**
 * Standalone Vue 3 descriptor for `@katlux/block-charts`.
 * Pass to `createKatlux({ blocks: [charts()] })`.
 */
export function charts(): IKatluxVueBlock {
	return {
		name: 'block-charts',
		components: {
			KAreaChart,
			KBarChart,
			KHeatMap,
			KLineChart,
			KPieChart,
			KScatterChart
		}
	}
}

export default charts
