<template lang="pug">
.KHourPicker
	KTextbox(
		:modelValue="modelValue"
		:placeholder="placeholder"
		:disabled="disabled"
		readonly
		@click="toggleDropdown"
	)
		template(#append)
			KIcon(iconname="clock" clickable @click="toggleDropdown")

	KDropdown(
		:isOpen="isOpen" 
		@update:isOpen="$emit('update:isOpen', $event)" 
		fullWidth
	)
		KHourSelect(
			:modelValue="modelValue"
			:step="step"
			:format="format"
			:startHour="startHour"
			:endHour="endHour"
			@update:modelValue="onTimeSelect"
		)
</template>

<script lang="ts" setup>
import KHourSelect from '@katlux/toolkit/components/KHourSelect/KHourSelect.global.vue'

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
.KHourPicker {
	position: relative;
	width: 100%;
}
</style>
