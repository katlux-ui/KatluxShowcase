<script lang="ts" setup>
import { computed } from 'vue'
import { useUIHourPickerLogic, KHourPickerDefaultProps, type KHourPickerProps } from './KHourPicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KHourPickerDefault from '@katlux/toolkit/templates/default/components/KHourPicker/KHourPicker.vue'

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
} = useUIHourPickerLogic(props as KHourPickerProps, emit as any)

const templateComponent = useTemplateComponent('KHourPicker', KHourPickerDefault)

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
