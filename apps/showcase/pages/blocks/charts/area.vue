<template lang="pug">
.chart-page
	h1 Area Chart
	p Filled area chart with multiple series. Zoom with Ctrl+scroll, drag to pan when zoomed.

	KPanel(title="Data Source Controls" class="mb-lg")
		.controls
			label Source:
			KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client (static)
			KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small
			KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large
			KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

	KPanel(title="Area Chart" class="mb-lg")
		KAreaChart(
			ref="chartRef"
			:data-provider="activeProvider"
			x-field="date"
			y-field="value"
			series-field="series"
			:animated="true"
			@click-point="onPointClick"
		)
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider } from '@katlux/providers'

const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<any>(null)

const clientItems = ref([
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 1, date: i + 1, series: 'Revenue', value: 40 + Math.round(Math.random() * 60) })),
	...Array.from({ length: 12 }, (_, i) => ({ id: i + 13, date: i + 1, series: 'Users', value: 20 + Math.round(Math.random() * 50) })),
])
const clientProvider = new CFlatClientDataProvider({})
clientProvider.setData(clientItems.value)

const serverProvider = shallowRef<CAPIFlatClientDataProvider | null>(null)
const activeProvider = computed(() => source.value === 'client' ? clientProvider : serverProvider.value)

const loadServer = async (size: 'small' | 'large') => {
	source.value = size === 'small' ? 'server-small' : 'server-large'
	const provider = new CAPIFlatClientDataProvider({ pageSize: -1 })
	await provider.setAPIUrl(`/api/charts/timeseries?size=${size}`)
	serverProvider.value = provider
}

const onPointClick = (item: any, index: number) => {
	alert(`Clicked point ${index}: ${JSON.stringify(item)}`)
}
</script>

<style lang="scss" scoped>
.chart-page {
	padding: 2rem; max-width: 1100px; margin: 0 auto;
	h1 { margin-bottom: 0.5rem; }
	p { color: var(--text-color-secondary, #6c757d); margin-bottom: 2rem; }
	.mb-lg { margin-bottom: 1.5rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } }
	.export-btn { margin-left: auto; }
}
</style>
