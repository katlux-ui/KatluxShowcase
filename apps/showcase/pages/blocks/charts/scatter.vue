<template lang="pug">
.chart-page
	h1 Scatter Chart
	p.api-description Bubble scatter plot. Point size driven by the 'size' field. Zoom and drag to explore dense large datasets.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Data Source Controls
							.controls
								label Source:
								KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client (static, 50 pts)
								KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small (50 pts)
								KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (5000 pts)
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

						KPanel.mb-lg
							template(#header) Scatter Chart
							ClientOnly
								KScatterChart(
									ref="chartRef"
									:data-provider="activeProvider"
									x-field="x"
									y-field="y"
									series-field="series"
									size-field="size"
									label-field="label"
									x-axis-title="Dimension X"
									y-axis-title="Dimension Y"
									:animated="true"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider
							  const clientProvider = new CFlatClientDataProvider()
							  clientProvider.setData([
							    { x: 12, y: 34, size: 5, series: 'Alpha', label: 'Point A' },
							    { x: 45, y: 78, size: 10, series: 'Alpha', label: 'Point B' }
							  ])

							  // 2. Component Usage
							  KScatterChart(
							    :data-provider="clientProvider"
							    x-field="x"
							    y-field="y"
							    series-field="series"
							    size-field="size"
							    label-field="label"
							    :animated="true"
							    @click-point="onPointClick"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KScatterChart component using these attributes. Server DataProviders fetch the full dataset via fetchAll() by default; pass :fetch-all="false" to opt out and use paginated data only.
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
										td Data property for the X-axis
									tr
										td yField
										td string
										td 'y'
										td Data property for the Y-axis
									tr
										td seriesField
										td string
										td 'series'
										td Data property to group scatter points/series
									tr
										td sizeField
										td string
										td 'size'
										td Data property for determining bubble size
									tr
										td labelField
										td string
										td 'label'
										td Data property for the bubble label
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
										td 20
										td Max zoom scale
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

const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<{ exportPng: () => void } | null>(null)

const seededRandom = (seed: number) => {
	const x = Math.sin(seed) * 10000
	return x - Math.floor(x)
}

const clientItems = ref(Array.from({ length: 50 }, (_, i) => ({
	id: i + 1,
	x: Math.round(seededRandom(i * 3 + 1) * 100 * 10) / 10,
	y: Math.round(seededRandom(i * 3 + 2) * 100 * 10) / 10,
	size: Math.round(1 + seededRandom(i * 3 + 3) * 30),
	series: i < 25 ? 'Alpha' : 'Beta',
	label: `Point ${i + 1}`
})))
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => source.value === 'client' ? clientProvider : serverProvider.value)

const loadServer = async (size: 'small' | 'large') => {
	source.value = size === 'small' ? 'server-small' : 'server-large'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl(`/api/charts/scatter?size=${size}`)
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
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } }
	.export-btn { margin-left: auto; }
}
</style>
