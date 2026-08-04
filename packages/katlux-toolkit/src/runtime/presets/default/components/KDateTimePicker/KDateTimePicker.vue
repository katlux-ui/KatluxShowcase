<template lang="pug">
.KDateTimePicker(ref="activatorRef" @click.stop="textboxClicked")
	label.k-input-label(v-if="label") {{ label }}
	KMaskTextbox(
		v-model="maskedModel" 
		:key="maskedModel" 
		:mask="format" 
		:placeholder="placeholder || (format || 'MM-DD-YYYY HH:mm')" 
		@click.stop="textboxClicked" 
		:showClear="showClear" 
		@clear="onClear"
		:validation="validation"
		:validationText="validationText"
	)
	KDropdown(v-model:isOpen="calendarShow" :anchorEl="activatorRef" :teleportTo="teleportTo")
		KGrid(direction="row" align="start" :noGap="false" wrap="nowrap").datetime-picker-grid
			.calendar-section
				KCalendar(view="month" :viewCount="1" :day="calendarDay" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
			.time-section
				KHourSelect(v-model="_time" :format="timeFormat" :step="timeStep" @update:modelValue="timeSelected")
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
	_time: string
	calendarDay: Date | string
	format: string
	timeFormat: string
	timeStep: number
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
	showClear: boolean
	textboxClicked: () => void
	onClear?: () => void
	dateSelected: (date: Date) => void
	timeSelected: (time: string) => void
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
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

const _time = computed({
	get: () => props._time,
	set: (value) => props.timeSelected(value)
})
</script>

<style lang="scss" scoped>
.KDateTimePicker {
	position: relative;
	.datetime-picker-grid {
		width: max-content;
		padding: 8px;
		background-color: var(--panel-bg-default);
		color: var(--font-color-primary);
		
		.calendar-section {
		}
		
		.time-section {
			min-width: 120px;
			
			:deep(.KHourSelect) {
				.time-list {
					max-height: 310px;
					overflow-y: auto;
				}
			}
		}
	}
}
</style>
