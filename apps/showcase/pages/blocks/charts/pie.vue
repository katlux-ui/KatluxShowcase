<template lang="pug">
.chart-page
	h1 Pie / Donut Chart
	p Animated pie chart with optional donut cutout. Hover to expand a segment. Click fires an event.

	KPanel(title="Controls" class="mb-lg")
		.controls
			label Type:
			KButton(size="small" :type="!donut ? 'primary' : 'light'" @click="donut = false") Pie
			KButton(size="small" :type="donut ? 'primary' : 'light'" @click="donut = true") Donut
			span.sep |
			label Source:
			KButton(size="small" :type="source === 'client' ? 'primary' : 'light'" @click="source = 'client'") Client
			KButton(size="small" :type="source === 'server' ? 'primary' : 'light'" @click="loadServer()") Server
			KButton.export-btn(size="small" type="light" @click="chartRef?.exportPng()") Export PNG

	KPanel(:title="donut ? 'Donut Chart' : 'Pie Chart'" class="mb-lg")
		KPieChart(
			ref="chartRef"
			:data-provider="activeProvider"
			label-field="category"
			value-field="value"
			:donut="donut"
			:animated="true"
			@click-point="onSliceClick"
		)

	p(v-if="lastClicked") Last clicked: {{ lastClicked }}
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider } from '@katlux/providers'

const donut = ref(false)
const source = ref<'client' | 'server'>('client')
const chartRef = ref<any>(null)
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

const onSliceClick = (item: any, index: number) => {
	alert(`Clicked slice ${index}: ${JSON.stringify(item)}`)
	lastClicked.value = `${item.category ?? item.label}: ${item.value}`
}
</script>

<style lang="scss" scoped>
.chart-page {
	padding: 2rem; max-width: 1100px; margin: 0 auto;
	h1 { margin-bottom: 0.5rem; }
	p { color: var(--text-color-secondary, #6c757d); margin-bottom: 2rem; }
	.mb-lg { margin-bottom: 1.5rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } .sep { color: var(--border-color-medium, #d1d5db); } }
	.export-btn { margin-left: auto; }
}
</style>
