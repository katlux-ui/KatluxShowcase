<template lang="pug">
.chart-page
	h1 Pie / Donut Chart
	p.api-description Animated pie chart with optional donut cutout. Hover to expand a segment. Click fires an event.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Controls
							.controls
								label Type:
								KButton(size="small" :type="!donut ? 'primary' : 'light'" @click="donut = false") Pie
								KButton(size="small" :type="donut ? 'primary' : 'light'" @click="donut = true") Donut
								span.sep |
								label Source:
								KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client
								KButton(size="small" :type="source === 'server' ? 'primary' : 'light'" @click="loadServer()") Server
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

						KPanel.mb-lg
							template(#header) {{ donut ? 'Donut Chart' : 'Pie Chart' }}
							ClientOnly
								KPieChart(
									ref="chartRef"
									:data-provider="activeProvider"
									label-field="category"
									value-field="value"
									:donut="donut"
									:animated="true"
									@click-point="onSliceClick"
								)
							p.last-clicked(v-if="lastClicked") Last clicked: {{ lastClicked }}

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider
							  const clientProvider = new CFlatClientDataProvider()
							  clientProvider.setData([
							    { category: 'Chrome', value: 65 },
							    { category: 'Safari', value: 19 }
							  ])

							  // 2. Component Usage
							  KPieChart(
							    :data-provider="clientProvider"
							    label-field="category"
							    value-field="value"
							    :donut="true"
							    :animated="true"
							    @click-point="onSliceClick"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KPieChart component using these attributes.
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
										td labelField
										td string
										td 'label'
										td Data property for the slice label
									tr
										td valueField
										td string
										td 'value'
										td Data property for the slice numerical size
									tr
										td donut
										td boolean
										td false
										td Enables a central cutout to form a Donut map
									tr
										td animated
										td boolean
										td true
										td Animates chart on load or data change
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
										td title
										td string
										td ''
										td Title rendered inside chart area
		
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
										td Triggered when a pie slice is clicked
									tr
										td hover-point
										td (item: any, index: number)
										td Triggered when hovering over a pie slice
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
										td Custom template for the slice tooltip
									tr
										td error
										td { error, reload }
										td Custom error fallback rendered when data loading fails
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider, type TDataRow } from '@katlux/providers'

const donut = ref(false)
const source = ref<'client' | 'server'>('client')
const chartRef = ref<{ exportPng: () => void } | null>(null)
const lastClicked = ref('')

const clientItems = ref([
	{ id: 1, category: 'Chrome', value: 65 },
	{ id: 2, category: 'Safari', value: 19 },
	{ id: 3, category: 'Firefox', value: 8 },
	{ id: 4, category: 'Edge', value: 4 },
	{ id: 5, category: 'Other', value: 4 },
])
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

// For pie: filter to just first group from server
const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => source.value === 'client' ? clientProvider : serverProvider.value)

const loadServer = async () => {
	source.value = 'server'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl('/api/charts/categories?size=small')
	serverProvider.value = provider
}

const onSliceClick = (item: TDataRow, index: number) => {
	alert(`Clicked slice ${index}: ${JSON.stringify(item)}`)
	lastClicked.value = `${item.category ?? item.label}: ${item.value}`
}
</script>

<style lang="scss" scoped>
.chart-page {
	h1 { margin-bottom: 0.5rem; }
	.mb-lg { margin-bottom: 2rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } .sep { color: var(--border-color-medium, #d1d5db); } }
	.export-btn { margin-left: auto; }
	.last-clicked {
		margin-top: 1rem;
		color: var(--color-primary, #6366f1);
	}
}
</style>
