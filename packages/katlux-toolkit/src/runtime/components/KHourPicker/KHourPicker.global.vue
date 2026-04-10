<script lang="ts" setup>
import { computed } from 'vue'
import { useKHourPickerLogic, KHourPickerDefaultProps, type KHourPickerProps } from './KHourPicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KHourPickerDefault from '../../presets/default/components/KHourPicker/KHourPicker.vue'

const props = defineProps(KHourPickerDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()

const {
	isOpen,
	inputValue,
	toggleDropdown,
	closeDropdown,
	onTimeSelect
} = useKHourPickerLogic(props as KHourPickerProps, emit as any)

const presetComponent = usePresetComponent('KHourPicker', KHourPickerDefault)

const templateProps = computed(() => ({
	modelValue: inputValue.value,
	isOpen: isOpen.value,
	step: props.step,
	format: props.format,
	startHour: props.startHour,
	endHour: props.endHour,
	placeholder: props.placeholder,
	disabled: props.disabled,
	toggleDropdown,
	closeDropdown,
	onTimeSelect
}))

const handleUpdateIsOpen = (val: boolean) => {
	isOpen.value = val
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{...templateProps, ...$attrs}"
	@update:isOpen="handleUpdateIsOpen"
)
</template>
