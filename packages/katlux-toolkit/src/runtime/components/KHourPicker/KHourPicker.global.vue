<script lang="ts" setup>
import { computed, watch } from 'vue'
import { useKHourPickerLogic, KHourPickerDefaultProps, type KHourPickerProps } from './KHourPicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KHourPickerDefault from '../../presets/default/components/KHourPicker/KHourPicker.vue'

const props = defineProps(KHourPickerDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
	(e: 'update:isOpen', value: boolean): void
}>()

const {
	isOpen,
	maskedModel,
	textboxClicked,
	closeDropdown,
	onTimeSelect,
	clear
} = useKHourPickerLogic(props as KHourPickerProps)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KHourPicker', KHourPickerDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	maskedModel: maskedModel.value,
	isOpen: isOpen.value,
	step: props.step,
	format: props.format,
	startHour: props.startHour,
	endHour: props.endHour,
	placeholder: props.placeholder,
	disabled: props.disabled,
	showClear: props.showClear,
	textboxClicked,
	closeDropdown,
	onTimeSelect,
	clear,
	validation: props.validation,
	validationText: props.validationText,
}))

const updateIsOpen = (val: boolean) => {
	isOpen.value = val
}

const updateMaskedModel = (val: string) => {
	maskedModel.value = val
}

// Watch internal maskedModel and emit updates
watch(maskedModel, (newVal) => {
	emit('update:modelValue', newVal)
})

// Watch internal isOpen and emit updates
watch(isOpen, (newVal) => {
	emit('update:isOpen', newVal)
})
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{...templateProps, ...$attrs}"
	@update:isOpen="updateIsOpen"
	@update:maskedModel="updateMaskedModel"
)
</template>
