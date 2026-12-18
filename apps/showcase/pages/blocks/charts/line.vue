<template lang="pug">
.chart-page
	h1 Line Chart
	p.api-description Multi-series line chart with zoom (Ctrl+scroll) and drag-to-pan when zoomed in.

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
								KButton(size="small" :type="source === 'last-30-days' ? 'primary' : 'light'" @click="source = 'last-30-days'") Last 30 Days
								KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small (36 rows)
								KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (3650 rows)
								KButton.wheel-nav-toggle(size="small" :type="wheelNavigation ? 'primary' : 'light'" :aria-pressed="wheelNavigation" @click="wheelNavigation = !wheelNavigation") Wheel Nav: {{ wheelNavigation ? 'On' : 'Off' }}
								KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

						KPanel.mb-lg
							template(#header) Line Chart
							ClientOnly
								KLineChart(
									ref="chartRef"
									:data-provider="activeProvider"
									x-field="date"
									y-field="value"
									series-field="series"
									:animated="true"
									:wheel-navigation="wheelNavigation"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // 1. Setup Data Provider (String Categories: Q1-Q4)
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
							  KLineChart(
							    :data-provider="quartersProvider"
							    x-field="date"
							    y-field="value"
							    series-field="series"
							    :animated="true"
							  )

			ShowcaseViewer
				template(#showcase)
					h3.streaming-title Streaming Chunks with Progressive Batch Ingestion
					p.api-description Configures #[code batchSize] on #[code CAPIFlatClientDataProvider] so Batch 1 renders immediately and subsequent chunks stream sequentially into the chart without freezing.
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Streaming Controls &amp; Telemetry
							.stream-telemetry
								.controls
									label Stream Preset:
									KButton(size="small" :type="streamSize === 'small' ? 'primary' : 'light'" @click="startStream('small')") Small (48 rows · 10/chunk)
									KButton(size="small" :type="streamSize === 'large' ? 'primary' : 'light'" @click="startStream('large')") Large (2000 rows · 200/chunk)
									KButton(size="small" type="light" @click="startStream(streamSize)") Restart Stream
								.stream-badges
									span.stream-badge(:class="isStreamLoading ? 'stream-badge--active' : 'stream-badge--done'") {{ isStreamLoading ? 'Streaming Chunks...' : 'Stream Complete' }}
									span.stream-badge.stream-badge--info {{ streamLoaded }} / {{ streamTotal }} Rows ({{ streamPercent }}%)
									span.stream-badge.stream-badge--chunks {{ streamChunkCount }} Chunks Received
								progress.stream-progress(:value="streamPercent" max="100")

						KPanel.mb-lg
							template(#header) Live Streaming Line Chart
							ClientOnly
								KLineChart(
									:data-provider="streamProvider"
									x-field="date"
									y-field="value"
									series-field="series"
									:animated="false"
									@click-point="onPointClick"
								)

				template(#code)
					CodeBlock
						pre.
							  // Stream batches sequentially and update the chart on each chunk
							  const streamProvider = new CAPIFlatClientDataProvider({
							    pageSize: -1,
							    batchSize: 100,
							    onBatchLoaded: (event) => {
							      console.log(`Chunk ${event.pageNumber}: ${event.totalLoaded}/${event.rowCount}`)
							    }
							  })
							  await streamProvider.setAPIUrl('/api/charts/timeseries?size=large&delay=60')

							  // Bind to KLineChart (disable entrance animation reset between chunks)
							  KLineChart(
							    :data-provider="streamProvider"
							    x-field="date"
							    y-field="value"
							    series-field="series"
							    :animated="false"
							  )

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KLineChart component using these attributes.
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
import { ref, computed, shallowRef, onMounted, onUnmounted } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider, type TDataRow } from '@katlux/providers'

const source = ref<'client' | 'quarters' | 'string-dates' | 'last-30-days' | 'server-small' | 'server-large'>('client')
const wheelNavigation = ref(true)
const chartRef = ref<{ exportPng: () => void } | null>(null)

const seededRandom = (seed: number) => {
	const x = Math.sin(seed) * 10000
	return x - Math.floor(x)
}

// 1. Numeric Items
const clientItems = ref([
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 1, date: i + 1, series: 'Revenue', value: 40 + Math.round(seededRandom(i + 1) * 60) })),
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 13, date: i + 1, series: 'Users', value: 20 + Math.round(seededRandom(i + 13) * 80) })),
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 25, date: i + 1, series: 'Sessions', value: 30 + Math.round(seededRandom(i + 25) * 70) })),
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

// 3b. Last 30 Days (30 daily data points)
const last30DaysProvider = new CFlatClientDataProvider({ pageSize: -1 })
last30DaysProvider.setData(
	Array.from({ length: 30 }, (_, i) => {
		const d = new Date(Date.UTC(2026, 2, i + 1))
		return {
			id: i + 1,
			date: d.toISOString().slice(0, 10),
			series: 'Daily Active Users',
			value: 100 + Math.round(seededRandom(i + 101) * 150)
		}
	})
)

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)

const activeProvider = computed(() => {
	if (source.value === 'client') return clientProvider
	if (source.value === 'quarters') return quarterlyProvider
	if (source.value === 'string-dates') return stringDatesProvider
	if (source.value === 'last-30-days') return last30DaysProvider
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

// 4. Streaming Chunks Example
const streamSize = ref<'small' | 'large'>('small')
const streamProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const isStreamLoading = ref(false)
const streamLoaded = ref(0)
const streamTotal = ref(0)
const streamPercent = ref(0)
const streamChunkCount = ref(0)
let unsubscribeStream: (() => void) | null = null
let activeStreamSeq = 0

const startStream = async (size: 'small' | 'large') => {
	streamSize.value = size
	const seq = ++activeStreamSeq
	unsubscribeStream?.()
	unsubscribeStream = null
	streamLoaded.value = 0
	streamTotal.value = 0
	streamPercent.value = 0
	streamChunkCount.value = 0
	isStreamLoading.value = true

	const batchSize = size === 'large' ? 200 : 10
	const delay = size === 'large' ? 60 : 100
	const provider = new CAPIFlatClientDataProvider({
		pageSize: -1,
		batchSize,
		onBatchLoaded: (ev) => {
			if (seq !== activeStreamSeq) return
			streamChunkCount.value++
			streamLoaded.value = ev.totalLoaded
			streamTotal.value = ev.rowCount
			streamPercent.value = ev.rowCount > 0 ? Math.min(100, Math.round((ev.totalLoaded / ev.rowCount) * 100)) : 0
		}
	})

	unsubscribeStream = provider.subscribe(() => {
		if (seq !== activeStreamSeq) return
		isStreamLoading.value = provider.isBatchLoading
		if (provider.batchProgress) {
			streamLoaded.value = provider.batchProgress.loaded
			streamTotal.value = provider.batchProgress.total
			streamPercent.value = provider.batchProgress.percent
		}
	})

	streamProvider.value = provider
	await provider.setAPIUrl(`/api/charts/timeseries?size=${size}&delay=${delay}`)
}

onMounted(() => {
	startStream('small')
})

onUnmounted(() => {
	activeStreamSeq++
	unsubscribeStream?.()
	unsubscribeStream = null
})
</script>

<style lang="scss" scoped>
.chart-page {
	h1 { margin-bottom: 0.5rem; }
	.mb-lg { margin-bottom: 2rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } }
	.export-btn { margin-left: auto; }

	.stream-telemetry {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.streaming-title {
		margin: 0 0 0.5rem;
		font-size: var(--font-size-lg, 1.15rem);
		font-weight: 600;
		color: var(--font-color-heading);
	}

	.stream-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.stream-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.25rem 0.6rem;
		border-radius: var(--border-radius-sm, 4px);
		font-size: var(--font-size-sm, 0.85rem);
		font-weight: 600;
		background: var(--bg-color-sunken, rgba(0, 0, 0, 0.06));
		color: var(--font-color-primary, inherit);

		&--active {
			background: var(--primary-100, rgba(99, 102, 241, 0.15));
			color: var(--primary-600, #4f46e5);
		}

		&--done {
			background: var(--success-100, rgba(16, 185, 129, 0.15));
			color: var(--success-700, #047857);
		}
	}

	.stream-progress {
		width: 100%;
		height: 8px;
		border-radius: var(--border-radius-sm, 4px);
		accent-color: var(--primary-500, #6366f1);
	}
}
</style>
