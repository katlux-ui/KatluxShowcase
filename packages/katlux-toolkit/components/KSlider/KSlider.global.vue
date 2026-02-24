<script setup lang="ts">
import { useUISliderLogic, KSliderDefaultProps, type KSliderProps } from './KSlider.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KSliderDefault from '@katlux/toolkit/templates/default/components/KSlider/KSlider.vue'

const props = defineProps(KSliderDefaultProps)
const valueModel = defineModel('value')

// Use the logic composable
const { 
	rangeMin, 
	rangeMax, 
	rangeStep, 
	isDisabled, 
	currentValue, 
	valuePercent 
} = useUISliderLogic(props as KSliderProps, valueModel)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KSlider', KSliderDefault)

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
