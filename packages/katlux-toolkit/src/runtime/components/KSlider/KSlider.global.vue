<script setup lang="ts">
import { useKSliderLogic, KSliderDefaultProps, type KSliderProps } from './KSlider.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KSliderDefault from '../../presets/default/components/KSlider/KSlider.vue'

const props = defineProps(KSliderDefaultProps)
const modelValue = defineModel<number>()
const valueModel = defineModel<number>('value')

const activeModel = computed(() => modelValue.value ?? valueModel.value)

// Use the logic composable
const { 
	rangeMin, 
	rangeMax, 
	rangeStep, 
	isDisabled, 
	currentValue, 
	valuePercent 
} = useKSliderLogic(props as KSliderProps, activeModel)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KSlider', KSliderDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	rangeMin: rangeMin.value,
	rangeMax: rangeMax.value,
	rangeStep: rangeStep.value,
	isDisabled: isDisabled.value,
	currentValue: currentValue.value,
	valuePercent: valuePercent.value,
}))

const handleUpdateValue = (val: number) => {
	modelValue.value = val
	valueModel.value = val
}
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="{ ...templateProps, ...$attrs }" @update:value="handleUpdateValue")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
