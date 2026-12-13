<script lang="ts" setup>
import { useKCalendarLogic, KCalendarDefaultProps } from './KCalendar.logic'
import type { KCalendarProps, KCalendarEmits } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KCalendarDefault from '../../presets/default/components/KCalendar/KCalendar.vue'

const props = defineProps(KCalendarDefaultProps)
const emit = defineEmits<KCalendarEmits>()

const {
	monthSelectedDay,
	actualYear,
	actualMonth,
	activeDate,
	goToPrev,
	goToNext,
	getMonthName,
	showingMonth,
	showingYear,
	getExpandedDefinedDays,
	getExpandedMarkedDays,
	dayClicked,
	hoverDate,
	onDayHover
} = useKCalendarLogic(props as KCalendarProps, emit)

const presetComponent = usePresetComponent('KCalendar', KCalendarDefault)

const templateProps = computed(() => ({
	view: props.view,
	viewCount: props.viewCount,
	range: props.range,
	actualYear: actualYear.value,
	actualMonth: actualMonth.value,
	activeDate: activeDate.value,
	monthSelectedDay: monthSelectedDay.value,
	rawMarkedDays: props.markedDays,
	goToPrev,
	goToNext,
	getMonthName,
	showingMonth,
	showingYear,
	getExpandedDefinedDays,
	getExpandedMarkedDays,
	dayClicked,
	hoverDate: hoverDate.value,
	onDayHover,
	min: props.min,
	max: props.max
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
