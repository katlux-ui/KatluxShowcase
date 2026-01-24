<script lang="ts" setup>
import { useUICalendarMonthLogic, UICalendarMonthDefaultProps, type UICalendarMonthProps, type UICalendarMonthEmits } from './UICalendarMonth.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UICalendarMonthDefault from '@nui/toolkit/templates/default/components/UICalendar/UICalendarMonth.vue'

const props = defineProps(UICalendarMonthDefaultProps)
const emit = defineEmits<UICalendarMonthEmits>()

const {
	weekdays,
	calendarDays,
	isMarked,
	isSelectedDay,
	getMarkedDayClass,
	selectDay,
	getCalendarDaysData
} = useUICalendarMonthLogic(props as UICalendarMonthProps, emit)

const templateComponent = useTemplateComponent('UICalendarMonth', UICalendarMonthDefault)

const templateProps = computed(() => ({
	month: props.month,
	year: props.year,
	weekdays: weekdays.value,
	calendarDays: calendarDays.value,
	isMarked,
	isSelectedDay,
	getMarkedDayClass,
	selectDay,
	getCalendarDaysData
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
</template>
