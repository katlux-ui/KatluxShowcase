<template lang="pug">
.chart-page
	h1 Heat Map
	p.api-description SVG-based heatmap. Small mode shows 7 days × 24 hours of activity. Large mode shows 52 weeks × 7 days.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Data Source Controls
							.controls
								label Source:
								KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client (days × hours)
								KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small (168 cells)
								KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (364 cells)
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportSvg()") Export SVG

						KPanel.mb-lg
							template(#header) Heat Map
							ClientOnly
								KHeatMap(
									ref="chartRef"
									:data-provider="activeProvider"
									row-field="row"
									column-field="column"
									value-field="value"
									color-low="#1e1e2e"
									color-high="#6366f1"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider
							  const clientProvider = new CFlatClientDataProvider()
							  clientProvider.setData([
							    { row: 'Mon', column: '09:00', value: 45 },
							    { row: 'Tue', column: '09:00', value: 65 }
							  ])

							  // 2. Component Usage
							  KHeatMap(
							    :data-provider="clientProvider"
							    row-field="row"
							    column-field="column"
							    value-field="value"
							    color-low="#1e1e2e"
							    color-high="#6366f1"
							    @click-point="onPointClick"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KHeatMap component using these attributes.
							table.api-table
								thead
									tr
										th Name
										th Type
										th Default
										th Description
								tbody
									tr
										td dataProvider
										td ADataProvider
										td -
										td Required. Provides chart dataset
									tr
										td fetchAll
										td boolean
										td true
										td Automatically fetches the full unpaginated dataset from server DataProviders via fetchAll(); set to false to opt out and use paginated data only
									tr
										td rowField
										td string
										td 'row'
										td Data property for the row (Y-axis) variable
									tr
										td columnField
										td string
										td 'column'
										td Data property for the column (X-axis) variable
									tr
										td valueField
										td string
										td 'value'
										td Data property for the numerical value dictating color
									tr
										td colorLow
										td string
										td '#1e1e2e'
										td Color gradient start (low values)
									tr
										td colorHigh
										td string
										td '#6366f1'
										td Color gradient end (high values)
									tr
										td colors
										td string[]
										td (palette)
										td Array of fallback colors
									tr
										td backgroundColor
										td string
										td '#ffffff'
										td Chart canvas background color
									tr
										td showLegend
										td boolean
										td true
										td Shows the color scale legend
									tr
										td xAxisTitle
										td string
										td ''
										td Title label for X axis
									tr
										td yAxisTitle
										td string
										td ''
										td Title label for Y axis
		
						KPanel
							template(#header) Events
							table.api-table
								thead
									tr
										th Name
										th Payload
										th Description
								tbody
									tr
										td click-point
										td (item: any, index: number)
										td Triggered when a cell is clicked
									tr
										td hover-point
										td (item: any, index: number)
										td Triggered when hovering over a cell
									tr
										td error
										td (error: string | null)
										td Emitted when data fetching fails or clears on reload
		
						KPanel
							template(#header) Slots
							table.api-table
								thead
									tr
										th Name
										th Props
										th Description
								tbody
									tr
										td tooltip
										td { item, index }
										td Custom template for the data point tooltip
									tr
										td error
										td { error, reload }
										td Custom error fallback rendered when data loading fails
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider, type TDataRow } from '@katlux/providers'

const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<{ exportSvg: () => void } | null>(null)

const seededRandom = (seed: number) => {
	const x = Math.sin(seed) * 10000
	return x - Math.floor(x)
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`)
const clientItems = ref(DAYS.flatMap((row, ri) =>
	HOURS.map((col, ci) => {
		const seed = ri * 24 + ci + 1
		return {
			id: seed,
			row, column: col,
			value: (row === 'Sat' || row === 'Sun')
				? Math.round(5 + seededRandom(seed) * 30)
				: (ci >= 9 && ci <= 18 ? Math.round(60 + seededRandom(seed) * 40) : Math.round(5 + seededRandom(seed) * 30))
		}
	})
))
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => source.value === 'client' ? clientProvider : serverProvider.value)

const loadServer = async (size: 'small' | 'large') => {
	source.value = size === 'small' ? 'server-small' : 'server-large'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl(`/api/charts/heatmap?size=${size}`)
	serverProvider.value = provider
}

const onPointClick = (item: TDataRow, index: number) => {
	alert(`Clicked cell ${index}: ${JSON.stringify(item)}`)
}
</script>

<style lang="scss" scoped>
.chart-page {

	h1 { margin-bottom: 0.5rem; }
	.mb-lg { margin-bottom: 2rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } }
	.export-btn { margin-left: auto; }
}
</style>
