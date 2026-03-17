<template lang="pug">
.chart-page
	h1 Heat Map
	p SVG-based heatmap. Small mode shows 7 days × 24 hours of activity. Large mode shows 52 weeks × 7 days.

	KPanel(title="Data Source Controls" class="mb-lg")
		.controls
			label Source:
			KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client (days × hours)
			KButton(size="small" :type="source === 'server-small' ? 'primary' : 'light'" @click="loadServer('small')") Server Small (168 cells)
			KButton(size="small" :type="source === 'server-large' ? 'primary' : 'light'" @click="loadServer('large')") Server Large (364 cells)
			KButton.export-btn(size="small" type="light" @click="chartRef?.exportSvg()") Export SVG

	KPanel(title="Heat Map" class="mb-lg")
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
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider } from '@katlux/providers'

const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<any>(null)

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`)
const clientItems = ref(DAYS.flatMap((row, ri) =>
	HOURS.map((col, ci) => ({
		id: ri * 24 + ci + 1,
		row, column: col,
		value: (row === 'Sat' || row === 'Sun') ? Math.round(5 + Math.random() * 30) : (ci >= 9 && ci <= 18 ? Math.round(60 + Math.random() * 40) : Math.round(5 + Math.random() * 30))
	}))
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

const onPointClick = (item: any, index: number) => {
	alert(`Clicked cell ${index}: ${JSON.stringify(item)}`)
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
