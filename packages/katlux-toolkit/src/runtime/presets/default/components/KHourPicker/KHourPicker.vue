<template lang="pug">
.KHourPicker(ref="activatorRef" v-click-outside="closeDropdown")
	KTextbox(
		:modelValue="modelValue"
		:placeholder="placeholder"
		:disabled="disabled"
		readonly
		@click.stop="toggleDropdown"
	)
		template(#append)
			KIcon(iconname="clock" clickable @click.stop="toggleDropdown")

	KDropdown(
		:isOpen="isOpen" 
		@update:isOpen="$emit('update:isOpen', $event)" 
		:anchorEl="activatorRef"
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
import { ref } from 'vue'
const activatorRef = ref<HTMLElement | null>(null)
import KHourSelect from '../../../../components/KHourSelect/KHourSelect.global.vue'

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
