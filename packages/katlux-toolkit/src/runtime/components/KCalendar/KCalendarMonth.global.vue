<script lang="ts" setup>
import { useKCalendarMonthLogic, KCalendarMonthDefaultProps } from './KCalendarMonth.logic'
import type { KCalendarMonthProps, KCalendarMonthEmits } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KCalendarMonthDefault from '../../presets/default/components/KCalendar/KCalendarMonth.vue'

const props = defineProps(KCalendarMonthDefaultProps)
const emit = defineEmits<KCalendarMonthEmits>()

const {
	weekdays,
	calendarDays,
	focusedDay,
	focusRequestId,
	isMarked,
	isSelectedDay,
	isRangeStart,
	isRangeEnd,
	isInRange,
	onDayHover,
	onDayKeyDown,
	getMarkedDayClass,
	selectDay,
	getCalendarDaysData,
	isDayDisabled
} = useKCalendarMonthLogic(props as KCalendarMonthProps, emit)

const presetComponent = usePresetComponent('KCalendarMonth', KCalendarMonthDefault)

const templateProps = computed(() => ({
	month: props.month,
	year: props.year,
	weekdays: weekdays.value,
	calendarDays: calendarDays.value,
	focusedDay: focusedDay.value,
	focusRequestId: focusRequestId.value,
	isMarked,
	isSelectedDay,
	isRangeStart,
	isRangeEnd,
	isInRange,
	onDayHover,
	onDayKeyDown,
	getMarkedDayClass,
	selectDay,
	getCalendarDaysData,
	isDayDisabled
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
