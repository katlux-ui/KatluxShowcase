<script setup lang="ts">
import { useUISliderLogic, UISliderDefaultProps, type UISliderProps } from './UISlider.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UISliderDefault from '@nui/toolkit/templates/default/components/UISlider/UISlider.vue'

const props = defineProps(UISliderDefaultProps)
const valueModel = defineModel('value')

// Use the logic composable
const { 
	rangeMin, 
	rangeMax, 
	rangeStep, 
	isDisabled, 
	currentValue, 
	valuePercent 
} = useUISliderLogic(props as UISliderProps, valueModel)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UISlider', UISliderDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	rangeMin: rangeMin.value,
	rangeMax: rangeMax.value,
	rangeStep: rangeStep.value,
	isDisabled: isDisabled.value,
	currentValue: currentValue.value,
	valuePercent: valuePercent.value,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" @update:value="valueModel = $event")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
