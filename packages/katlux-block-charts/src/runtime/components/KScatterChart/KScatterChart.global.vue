<script lang="ts" setup>
import { ref, type PropType } from 'vue'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import type {
	KChartZoomableExposedMethods,
	TChartDataProviderInput,
	TChartRecord
} from '../../../../types'
import KScatterChartDefault from './KScatterChart.vue'

const props = defineProps({
	dataProvider: { type: Object as PropType<TChartDataProviderInput>, default: undefined },
	fetchAll: { type: Boolean, default: true },
	xField: { type: String, default: 'x' },
	yField: { type: String, default: 'y' },
	seriesField: { type: String, default: 'series' },
	sizeField: { type: String, default: 'size' },
	labelField: { type: String, default: 'label' },
	animated: { type: Boolean, default: true },
	zoomable: { type: Boolean, default: true },
	wheelNavigation: { type: Boolean, default: true },
	maxZoom: { type: Number, default: 20 },
	colors: { type: Array as PropType<string[]>, default: () => ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a855f7', '#14b8a6', '#fb923c'] },
	backgroundColor: { type: String, default: '#ffffff' },
	showLegend: { type: Boolean, default: true },
	xAxisTitle: { type: String, default: '' },
	yAxisTitle: { type: String, default: '' }
})

const emit = defineEmits<{
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
	'zoom-change': [scale: number]
	'pan-change': [offset: { x: number; y: number }]
	'error': [error: string | null]
}>()

const innerRef = ref<Partial<KChartZoomableExposedMethods> | null>(null)
const presetComponent = usePresetComponent('KScatterChart', KScatterChartDefault)

defineExpose<KChartZoomableExposedMethods>({
	zoomIn: () => innerRef.value?.zoomIn?.(),
	zoomOut: () => innerRef.value?.zoomOut?.(),
	resetZoom: () => innerRef.value?.resetZoom?.(),
	reload: () => innerRef.value?.reload?.(),
	exportPng: () => innerRef.value?.exportPng?.(),
	exportSvg: () => innerRef.value?.exportSvg?.()
})
</script>

<template lang="pug">
component(
	:is="presetComponent"
	ref="innerRef"
	v-bind="props"
	@click-point="(item, index) => emit('click-point', item, index)"
	@hover-point="(item, index) => emit('hover-point', item, index)"
	@zoom-change="(scale) => emit('zoom-change', scale)"
	@pan-change="(offset) => emit('pan-change', offset)"
	@error="(error) => emit('error', error)"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
