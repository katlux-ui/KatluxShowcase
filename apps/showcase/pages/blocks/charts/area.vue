<template lang="pug">
.chart-page
	h1 Area Chart
	p.api-description Filled area chart with multiple series. Zoom with Ctrl+scroll, drag to pan when zoomed.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Data Source Controls
							.controls
								label Source:
								KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Numeric (1-12)
								KButton(size="small" :type="source === 'quarters' ? 'primary' : 'light'" @click="source = 'quarters'") Categories (Q1-Q4)
								KButton(size="small" :type="source === 'string-dates' ? 'primary' : 'light'" @click="source = 'string-dates'") Date Strings (May 1-5)
								KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small
								KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

						KPanel.mb-lg
							template(#header) Area Chart
							ClientOnly
								KAreaChart(
									ref="chartRef"
									:data-provider="activeProvider"
									x-field="date"
									y-field="value"
									series-field="series"
									:animated="true"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider (Quarterly Categories: Q1-Q4)
							  const quartersProvider = new CFlatClientDataProvider()
							  quartersProvider.setData([
							    { date: 'Q1', series: 'Revenue', value: 120 },
							    { date: 'Q2', series: 'Revenue', value: 180 },
							    { date: 'Q3', series: 'Revenue', value: 240 },
							    { date: 'Q4', series: 'Revenue', value: 310 }
							  ])

							  // 2. Setup Data Provider (Date Strings: May 1-5)
							  const stringDatesProvider = new CFlatClientDataProvider()
							  stringDatesProvider.setData([
							    { date: 'May 1', series: 'Sales', value: 32 },
							    { date: 'May 2', series: 'Sales', value: 48 },
							    { date: 'May 3', series: 'Sales', value: 65 }
							  ])

							  // 3. Component Usage
							  KAreaChart(
							    :data-provider="quartersProvider"
							    x-field="date"
							    y-field="value"
							    series-field="series"
							    :animated="true"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KAreaChart component using these attributes.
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
										td xField
										td string
										td 'x'
										td Data property for the X-axis (supports numbers, ISO dates, and string categories like Q1-Q4 or May 1)
									tr
										td yField
										td string
										td 'y'
										td Data property for the Y-axis
									tr
										td seriesField
										td string
										td 'series'
										td Data property to group lines/series
									tr
										td animated
										td boolean
										td true
										td Animates chart on load or data change
									tr
										td zoomable
										td boolean
										td true
										td Allows Ctrl+Scroll zooming
									tr
										td maxZoom
										td number
										td 10
										td Max zoom scale
									tr
										td stacked
										td boolean
										td false
										td Whether areas visually stack
									tr
										td colors
										td string[]
										td (palette)
										td Array of series colors
									tr
										td backgroundColor
										td string
										td '#ffffff'
										td Chart canvas background color
									tr
										td showLegend
										td boolean
										td true
										td Shows series legend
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
										td Triggered when a data point is clicked
									tr
										td hover-point
										td (item: any, index: number)
										td Triggered when hovering over a data point
									tr
										td zoom-change
										td (scale: number)
										td Emitted on chart zoom
									tr
										td pan-change
										td (offset: { x: number, y: number })
										td Emitted on chart pan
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

const source = ref<'client' | 'quarters' | 'string-dates' | 'server-small' | 'server-large'>('client')
const chartRef = ref<{ exportPng: () => void } | null>(null)

const seededRandom = (seed: number) => {
	const x = Math.sin(seed) * 10000
	return x - Math.floor(x)
}

// 1. Numeric Items
const clientItems = ref([
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 1, date: i + 1, series: 'Revenue', value: 40 + Math.round(seededRandom(i + 1) * 60) })),
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 13, date: i + 1, series: 'Users', value: 20 + Math.round(seededRandom(i + 13) * 50) })),
])
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

// 2. Quarterly Categories (Q1-Q4)
const quarterlyProvider = new CFlatClientDataProvider({})
quarterlyProvider.setData([
	{ date: 'Q1', series: 'Revenue', value: 120 },
	{ date: 'Q2', series: 'Revenue', value: 180 },
	{ date: 'Q3', series: 'Revenue', value: 240 },
	{ date: 'Q4', series: 'Revenue', value: 310 },
	{ date: 'Q1', series: 'Profit', value: 45 },
	{ date: 'Q2', series: 'Profit', value: 75 },
	{ date: 'Q3', series: 'Profit', value: 110 },
	{ date: 'Q4', series: 'Profit', value: 160 },
])

// 3. String Dates (May 1 - May 5)
const stringDatesProvider = new CFlatClientDataProvider({})
stringDatesProvider.setData([
	{ date: 'May 1', series: 'Sales', value: 32 },
	{ date: 'May 2', series: 'Sales', value: 48 },
	{ date: 'May 3', series: 'Sales', value: 65 },
	{ date: 'May 4', series: 'Sales', value: 52 },
	{ date: 'May 5', series: 'Sales', value: 78 },
	{ date: 'May 1', series: 'Target', value: 40 },
	{ date: 'May 2', series: 'Target', value: 45 },
	{ date: 'May 3', series: 'Target', value: 50 },
	{ date: 'May 4', series: 'Target', value: 55 },
	{ date: 'May 5', series: 'Target', value: 60 },
])

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => {
	if (source.value === 'client') return clientProvider
	if (source.value === 'quarters') return quarterlyProvider
	if (source.value === 'string-dates') return stringDatesProvider
	return serverProvider.value
})

const loadServer = async (size: 'small' | 'large') => {
	source.value = size === 'small' ? 'server-small' : 'server-large'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl(`/api/charts/timeseries?size=${size}`)
	serverProvider.value = provider
}

const onPointClick = (item: TDataRow, index: number) => {
	alert(`Clicked point ${index}: ${JSON.stringify(item)}`)
}
</script>

<style lang="scss" scoped>
.chart-page {
	h1 { margin-bottom: 0.5rem; }
	.mb-lg { margin-bottom: 2rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;}
	.export-btn { margin-left: auto; }
}
</style>
