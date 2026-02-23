<template lang="pug">
.UIHourPicker
	UITextbox(
		:modelValue="modelValue"
		:placeholder="placeholder"
		:disabled="disabled"
		readonly
		@click="toggleDropdown"
	)
		template(#append)
			UIIcon(iconname="clock" clickable @click="toggleDropdown")

	UIDropdown(
		:isOpen="isOpen" 
		@update:isOpen="$emit('update:isOpen', $event)" 
		fullWidth
	)
		UIHourSelect(
			:modelValue="modelValue"
			:step="step"
			:format="format"
			:startHour="startHour"
			:endHour="endHour"
			@update:modelValue="onTimeSelect"
		)
</template>

<script lang="ts" setup>
import UIHourSelect from '@nui/toolkit/components/UIHourSelect/UIHourSelect.global.vue'

defineProps<{
	modelValue: string
	isOpen: boolean
	step: number
	format: string
	startHour: string
	endHour?: string
	placeholder: string
	disabled: boolean
	toggleDropdown: () => void
	closeDropdown: () => void
	onTimeSelect: (time: string) => void
}>()

defineEmits<{
	(e: 'update:isOpen', value: boolean): void
}>()
</script>

<style lang="scss" scoped>
.UIHourPicker {
	position: relative;
	width: 100%;
}
</style>
