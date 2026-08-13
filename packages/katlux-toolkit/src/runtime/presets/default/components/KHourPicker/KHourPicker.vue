<template lang="pug">
.KHourPicker(ref="activatorRef")
	label.k-input-label(v-if="label") {{ label }}
	KMaskTextbox(
		v-model:maskedValue="maskedModel"
		:mask="format"
		:placeholder="placeholder"
		:showClear="showClear"
		@click.stop="textboxClicked"
		@clear="clear"
		:validation="validation"
		:validationText="validationText"
	)
		template(#append)
			KIcon(iconname="clock" clickable @click.stop="textboxClicked")

	KDropdown(
		:isOpen="isOpen" 
		@update:isOpen="$emit('update:isOpen', $event)" 
		:anchorEl="activatorRef"
	)
		KHourSelect(
			:modelValue="maskedModel"
			:step="step"
			:format="format"
			:startHour="startHour"
			:endHour="endHour"
			@update:modelValue="onTimeSelect"
		)
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
const activatorRef = ref<HTMLElement | null>(null)
import KHourSelect from '../../../../components/KHourSelect/KHourSelect.global.vue'
import KMaskTextbox from '../../../../components/KMaskTextbox/KMaskTextbox.global.vue'

const props = defineProps<{
	label?: string
	maskedModel: string
	isOpen: boolean
	step: number
	format: string
	startHour: string
	endHour?: string
	placeholder: string
	disabled: boolean
	showClear: boolean
	textboxClicked: () => void
	closeDropdown: () => void
	onTimeSelect: (time: string) => void
	clear: () => void
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:isOpen', value: boolean): void
	(e: 'update:maskedModel', value: string): void
}>()

const maskedModel = computed({
	get: () => props.maskedModel,
	set: (value) => emit('update:maskedModel', value)
})
</script>

<style lang="scss" scoped>
.KHourPicker {
	position: relative;
	width: 100%;
}
</style>
