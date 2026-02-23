<template lang="pug">
.UIDateTimePicker
	UIMaskTextbox(v-model="maskedModel" :key="maskedModel" :mask="format" :placeholder="format" @click="textboxClicked" showClear)
	UIDropdown(v-model:isOpen="calendarShow" fullWidth)
		.datetime-picker-content
			.calendar-section
				UICalendar(view="month" :viewCount="1" :day="calendarDay" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
			.time-section
				UIHourSelect(v-model="_time" :format="timeFormat" :step="timeStep" @update:modelValue="timeSelected")
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@nui/toolkit/components/UICalendar/types.ts'

const props = defineProps<{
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
	textboxClicked: () => void
	dateSelected: (date: Date) => void
	timeSelected: (time: string) => void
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
.UIDateTimePicker {
	.datetime-picker-content {
		display: flex;
		gap: 16px;
		padding: 8px;
		
		.calendar-section {
			flex: 1;
		}
		
		.time-section {
			min-width: 120px;
			display: flex;
			flex-direction: column;
			
			:deep(.UIHourSelect) {
				display: flex;
				flex-direction: column;
				
				.time-list {
					max-height: 280px;
					overflow-y: auto;
				}
			}
		}
	}
}
</style>
