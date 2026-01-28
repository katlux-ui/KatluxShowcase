<script setup lang="ts">
import { useUIRangeSliderLogic, UIRangeSliderDefaultProps, type UIRangeSliderProps } from './UIRangeSlider.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIRangeSliderDefault from '@nui/toolkit/templates/default/components/UIRangeSlider/UIRangeSlider.vue'

const props = defineProps(UIRangeSliderDefaultProps)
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
} = useUIRangeSliderLogic(props as UIRangeSliderProps, minModel, maxModel)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UIRangeSlider', UIRangeSliderDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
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
component(:is="templateComponent" v-bind="templateProps" @update:minValue="minModel = $event" @update:maxValue="maxModel = $event")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
