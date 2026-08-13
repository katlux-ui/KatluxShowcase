<template lang="pug">
.KDatePicker(ref="activatorRef")
	label.k-input-label(v-if="label") {{ label }}
	KMaskTextbox(
		v-model="maskedModel" 
		:key="maskedModel" 
		:mask="format" 
		:placeholder="placeholder || format" 
		@click.stop="textboxClicked" 
		:showClear="showClear" 
		@clear="onClear"
		:validation="validation"
		:validationText="validationText"
	)
	KDropdown(v-model:isOpen="calendarShow" :anchorEl="activatorRef" :teleportTo="teleportTo" :align="align")
		KCalendar(view="month" :viewCount="1" :day="calendarDay" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
</template>

<script lang="ts" setup>
import { computed, watch, ref } from 'vue'
const activatorRef = ref<HTMLElement | null>(null)
import type {
	IMarkedDay,
	IDefinedDay,
} from '../../../../components/KCalendar/types'

const props = defineProps<{
	label?: string
	maskedModel: string
	calendarShow: boolean
	_date: any
	calendarDay: Date | string
	format: string
	showClear: boolean
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
	textboxClicked: () => void
	onClear?: () => void
	dateSelected: (date: Date) => void
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	align?: 'left' | 'right'
}>()

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
}>()

const maskedModel = computed({
	get: () => props.maskedModel,
	set: (value) => emit('update:maskedModel', value)
})

const calendarShow = computed({
	get: () => props.calendarShow,
	set: (value) => emit('update:calendarShow', value)
})

// Debug: watch prop changes
watch(() => props.maskedModel, (newVal) => {
})
</script>

<style lang="scss" scoped>
</style>
