<script lang="ts" setup>
import { useUICalendarMonthLogic, KCalendarMonthDefaultProps, type KCalendarMonthProps, type KCalendarMonthEmits } from './KCalendarMonth.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KCalendarMonthDefault from '@katlux/toolkit/presets/default/components/KCalendar/KCalendarMonth.vue'

const props = defineProps(KCalendarMonthDefaultProps)
const emit = defineEmits<KCalendarMonthEmits>()

const {
	weekdays,
	calendarDays,
	isMarked,
	isSelectedDay,
	getMarkedDayClass,
	selectDay,
	getCalendarDaysData
} = useUICalendarMonthLogic(props as KCalendarMonthProps, emit)

const presetComponent = usePresetComponent('KCalendarMonth', KCalendarMonthDefault)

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
component(:is="presetComponent" v-bind="templateProps")
</template>
