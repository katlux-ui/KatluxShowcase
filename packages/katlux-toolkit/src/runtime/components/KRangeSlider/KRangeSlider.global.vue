<script setup lang="ts">
import { useKRangeSliderLogic, KRangeSliderDefaultProps, type KRangeSliderProps } from './KRangeSlider.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KRangeSliderDefault from '../../presets/default/components/KRangeSlider/KRangeSlider.vue'

const props = defineProps(KRangeSliderDefaultProps)
const modelValue = defineModel<[number, number] | number[]>()
const minModel = defineModel<number>('minValue')
const maxModel = defineModel<number>('maxValue')

const activeMinModel = computed(() => minModel.value ?? modelValue.value?.[0])
const activeMaxModel = computed(() => maxModel.value ?? modelValue.value?.[1])

// Use the logic composable
const { 
	rangeMin, 
	rangeMax, 
	rangeStep, 
	isDisabled, 
	currentMinValue, 
	currentMaxValue,
	minPercent, 
	maxPercent 
} = useKRangeSliderLogic(props as KRangeSliderProps, activeMinModel, activeMaxModel)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KRangeSlider', KRangeSliderDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	rangeMin: rangeMin.value,
	rangeMax: rangeMax.value,
	rangeStep: rangeStep.value,
	isDisabled: isDisabled.value,
	currentMinValue: currentMinValue.value,
	currentMaxValue: currentMaxValue.value,
	minPercent: minPercent.value,
	maxPercent: maxPercent.value,
}))

const handleUpdateMin = (val: number) => {
	minModel.value = val
	const currentMax = maxModel.value ?? modelValue.value?.[1] ?? currentMaxValue.value
	modelValue.value = [val, currentMax]
}

const handleUpdateMax = (val: number) => {
	maxModel.value = val
	const currentMin = minModel.value ?? modelValue.value?.[0] ?? currentMinValue.value
	modelValue.value = [currentMin, val]
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{ ...templateProps, ...$attrs }" 
	@update:minValue="handleUpdateMin" 
	@update:maxValue="handleUpdateMax"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
