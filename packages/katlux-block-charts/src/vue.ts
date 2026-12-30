import type { IKatluxVueBlock } from '@katlux/toolkit/types'
import KAreaChart from './runtime/components/KAreaChart/KAreaChart.vue'
import KBarChart from './runtime/components/KBarChart/KBarChart.vue'
import KHeatMap from './runtime/components/KHeatMap/KHeatMap.vue'
import KLineChart from './runtime/components/KLineChart/KLineChart.vue'
import KPieChart from './runtime/components/KPieChart/KPieChart.vue'
import KScatterChart from './runtime/components/KScatterChart/KScatterChart.vue'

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
