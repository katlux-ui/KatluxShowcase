<script lang="ts" setup>
import { ref, type PropType } from 'vue'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import type {
	KChartExposedMethods,
	TChartDataProviderInput,
	TChartRecord
} from '../../../../types'
import KPieChartDefault from './KPieChart.vue'

const props = defineProps({
	dataProvider: { type: Object as PropType<TChartDataProviderInput>, default: undefined },
	fetchAll: { type: Boolean, default: true },
	labelField: { type: String, default: 'label' },
	valueField: { type: String, default: 'value' },
	donut: { type: Boolean, default: false },
	animated: { type: Boolean, default: true },
	colors: { type: Array as PropType<string[]>, default: () => ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a855f7', '#14b8a6', '#fb923c'] },
	backgroundColor: { type: String, default: '#ffffff' },
	showLegend: { type: Boolean, default: true },
	title: { type: String, default: '' }
})

const emit = defineEmits<{
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
	'error': [error: string | null]
}>()

const innerRef = ref<Partial<KChartExposedMethods> | null>(null)
const presetComponent = usePresetComponent('KPieChart', KPieChartDefault)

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
