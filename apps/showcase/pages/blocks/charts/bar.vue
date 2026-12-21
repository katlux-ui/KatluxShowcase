<template lang="pug">
.chart-page
	h1 Bar Chart
	p.api-description Clustered, stacked, and simple bar charts. Zoom (Ctrl+scroll) narrows the visible categories. Drag to pan when zoomed.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Controls
							.controls
								label Mode:
								KButton(size="small" :type="mode === 'clustered' ? 'primary' : 'light'" @click="mode = 'clustered'") Clustered
								KButton(size="small" :type="mode === 'stacked' ? 'primary' : 'light'" @click="mode = 'stacked'") Stacked
								KButton(size="small" :type="mode === 'simple' ? 'primary' : 'light'" @click="mode = 'simple'") Simple
								span.sep |
								label Source:
								KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client
								KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small
								KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (100 cats)
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

						KPanel.mb-lg
							template(#header) Bar Chart
							ClientOnly
								KBarChart(
									ref="chartRef"
									:data-provider="activeProvider"
									category-field="category"
									value-field="value"
									group-field="group"
									:mode="mode"
									:animated="true"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider
							  const clientProvider = new CFlatClientDataProvider()
							  clientProvider.setData([
							    { category: 'Jan', group: 'A', value: 45 },
							    { category: 'Jan', group: 'B', value: 65 }
							  ])

							  // 2. Component Usage
							  KBarChart(
							    :data-provider="clientProvider"
							    category-field="category"
							    value-field="value"
							    group-field="group"
							    mode="clustered"
							    :animated="true"
							    @click-point="onPointClick"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KBarChart component using these attributes.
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
										td categoryField
										td string
										td 'category'
										td Data property for the categorical axes
									tr
										td valueField
										td string
										td 'value'
										td Data property for the numerical value axes
									tr
										td groupField
										td string
										td 'group'
										td Data property to group clustered/stacked bars
									tr
										td mode
										td 'simple' | 'clustered' | 'stacked'
										td 'clustered'
										td Visual style of the bar rendering
									tr
										td orientation
										td 'vertical' | 'horizontal'
										td 'vertical'
										td Orientation of the bars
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
										td 8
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
										td Triggered when a bar is clicked
									tr
										td hover-point
										td (item: any, index: number)
										td Triggered when hovering over a bar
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

const mode = ref<'clustered' | 'stacked' | 'simple'>('clustered')
const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<{ exportPng: () => void } | null>(null)

const seededRandom = (seed: number) => {
	const x = Math.sin(seed) * 10000
	return x - Math.floor(x)
}

const cats = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const groups = ['Group A', 'Group B', 'Group C']
const clientItems = ref(cats.flatMap((category, i) =>
	groups.map((group, j) => ({ id: i * 3 + j + 1, category, group, value: 20 + Math.round(seededRandom(i * 3 + j + 1) * 180) }))
))
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => source.value === 'client' ? clientProvider : serverProvider.value)

const loadServer = async (size: 'small' | 'large') => {
	source.value = size === 'small' ? 'server-small' : 'server-large'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl(`/api/charts/categories?size=${size}`)
	serverProvider.value = provider
}

const onPointClick = (item: TDataRow, index: number) => {
	alert(`Clicked bar ${index}: ${JSON.stringify(item)}`)
}
</script>

<style lang="scss" scoped>
.chart-page {
	h1 { margin-bottom: 0.5rem; }
	.mb-lg { margin-bottom: 2rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } .sep { color: var(--border-color-medium, #d1d5db); margin: 0 0.25rem; } }
	.export-btn { margin-left: auto; }
}
</style>
