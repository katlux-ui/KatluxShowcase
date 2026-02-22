<script lang="ts" setup>
import { computed } from 'vue'
import { useUIHourPickerLogic, UIHourPickerDefaultProps, type UIHourPickerProps } from './UIHourPicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import UIHourPickerDefault from '@nui/toolkit/templates/default/components/UIHourPicker/UIHourPicker.vue'

const props = defineProps(UIHourPickerDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()

const {
	isOpen,
	inputValue,
	toggleDropdown,
	closeDropdown,
	onTimeSelect
} = useUIHourPickerLogic(props as UIHourPickerProps, emit as any)

const templateComponent = useTemplateComponent('UIHourPicker', UIHourPickerDefault)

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
	:is="templateComponent" 
	v-bind="templateProps"
	@update:isOpen="handleUpdateIsOpen"
)
</template>
