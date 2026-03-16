<template lang="pug">
.chart-page
	h1 Bar Chart
	p Clustered, stacked and simple bar charts. Zoom (Ctrl+scroll) narrows the visible categories. Drag to pan when zoomed.

	KPanel(title="Controls" class="mb-lg")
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

	KPanel(title="Bar Chart" class="mb-lg")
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
</template>

<script lang="ts" setup>
import { ref, computed, shallowRef } from 'vue'
import { CFlatClientDataProvider, CAPIFlatClientDataProvider } from '@katlux/providers'

const mode = ref<'clustered' | 'stacked' | 'simple'>('clustered')
const source = ref<'client' | 'server-small' | 'server-large'>('client')
const chartRef = ref<any>(null)

const cats = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const groups = ['Group A', 'Group B', 'Group C']
const clientItems = ref(cats.flatMap((category, i) =>
	groups.map((group, j) => ({ id: i * 3 + j + 1, category, group, value: 20 + Math.round(Math.random() * 180) }))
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

const onPointClick = (item: any, index: number) => {
	alert(`Clicked bar ${index}: ${JSON.stringify(item)}`)
}
</script>

<style lang="scss" scoped>
.chart-page {
	padding: 2rem; max-width: 1100px; margin: 0 auto;
	h1 { margin-bottom: 0.5rem; }
	p { color: var(--text-color-secondary, #6c757d); margin-bottom: 2rem; }
	.mb-lg { margin-bottom: 1.5rem; }
	.controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; label { font-weight: 600; margin-right: 0.25rem; } .sep { color: var(--border-color-medium, #d1d5db); margin: 0 0.25rem; } }
	.export-btn { margin-left: auto; }
}
</style>
