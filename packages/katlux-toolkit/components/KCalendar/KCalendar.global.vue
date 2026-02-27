<script lang="ts" setup>
import { useUICalendarLogic, KCalendarDefaultProps, type KCalendarProps, type KCalendarEmits } from './KCalendar.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KCalendarDefault from '@katlux/toolkit/presets/default/components/KCalendar/KCalendar.vue'

const props = defineProps(KCalendarDefaultProps)
const emit = defineEmits<KCalendarEmits>()

const {
	monthSelectedDay,
	actualYear,
	goToPrev,
	goToNext,
	getMonthName,
	showingMonth,
	showingYear,
	getExpandedDefinedDays,
	getExpandedMarkedDays,
	dayClicked
} = useUICalendarLogic(props as KCalendarProps, emit)

const presetComponent = usePresetComponent('KCalendar', KCalendarDefault)

const templateProps = computed(() => ({
	view: props.view,
	viewCount: props.viewCount,
	actualYear: actualYear.value,
	monthSelectedDay: monthSelectedDay.value,
	goToPrev,
	goToNext,
	getMonthName,
	showingMonth,
	showingYear,
	getExpandedDefinedDays,
	getExpandedMarkedDays,
	dayClicked
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
