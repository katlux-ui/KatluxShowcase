<script lang="ts" setup>
import { useUICalendarLogic, KCalendarDefaultProps, type KCalendarProps, type KCalendarEmits } from './KCalendar.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KCalendarDefault from '@katlux/toolkit/templates/default/components/KCalendar/KCalendar.vue'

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

const templateComponent = useTemplateComponent('KCalendar', KCalendarDefault)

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
component(:is="templateComponent" v-bind="templateProps")
</template>
