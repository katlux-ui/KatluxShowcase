<script lang="ts" setup>
import { ref, type PropType } from 'vue'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import type {
	KChartExposedMethods,
	TChartDataProviderInput,
	TChartRecord
} from '../../../../types'
import KHeatMapDefault from './KHeatMap.vue'

const props = defineProps({
	dataProvider: { type: Object as PropType<TChartDataProviderInput>, default: undefined },
	fetchAll: { type: Boolean, default: true },
	rowField: { type: String, default: 'row' },
	columnField: { type: String, default: 'column' },
	valueField: { type: String, default: 'value' },
	colorLow: { type: String, default: '#1e1e2e' },
	colorHigh: { type: String, default: '#6366f1' },
	colors: { type: Array as PropType<string[]>, default: () => ['#1e1e2e', '#313244', '#45475a', '#585b70', '#cba6f7', '#f5c2e7', '#eba0ac', '#f38ba8'] },
	backgroundColor: { type: String, default: '#ffffff' },
	showLegend: { type: Boolean, default: true },
	xAxisTitle: { type: String, default: '' },
	yAxisTitle: { type: String, default: '' }
})

const emit = defineEmits<{
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
	'error': [error: string | null]
}>()

const innerRef = ref<Partial<KChartExposedMethods> | null>(null)
const presetComponent = usePresetComponent('KHeatMap', KHeatMapDefault)

defineExpose<KChartExposedMethods>({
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
	@error="(error) => emit('error', error)"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
