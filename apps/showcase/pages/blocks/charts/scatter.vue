<template lang="pug">
.chart-page
	h1 Scatter Chart
	p Bubble scatter plot. Point size driven by the 'size' field. Zoom and drag to explore dense large datasets.

	KPanel(title="Data Source Controls" class="mb-lg")
		.controls
			label Source:
			KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client (static, 50 pts)
			KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small (50 pts)
			KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (5000 pts)
			KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

	KPanel(title="Scatter Chart" class="mb-lg")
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
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider } from '@katlux/providers'

const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<any>(null)

const clientItems = ref(Array.from({ length: 50 }, (_, i) => ({
	id: i + 1,
	x: Math.round(Math.random() * 100 * 10) / 10,
	y: Math.round(Math.random() * 100 * 10) / 10,
	size: Math.round(1 + Math.random() * 30),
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
