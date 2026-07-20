<script setup lang="ts">
import { useKRangeSliderLogic, KRangeSliderDefaultProps, type KRangeSliderProps } from './KRangeSlider.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KRangeSliderDefault from '../../presets/default/components/KRangeSlider/KRangeSlider.vue'

const props = defineProps(KRangeSliderDefaultProps)
const minModel = defineModel('minValue')
const maxModel = defineModel('maxValue')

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
} = useKRangeSliderLogic(props as KRangeSliderProps, minModel, maxModel)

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
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:minValue="minModel = $event" @update:maxValue="maxModel = $event")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
