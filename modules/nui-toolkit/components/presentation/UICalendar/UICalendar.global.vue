<script lang="ts" setup>
import { useUICalendarLogic, UICalendarDefaultProps, type UICalendarProps, type UICalendarEmits } from './UICalendar.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UICalendarDefault from '@nui/toolkit/templates/default/components/UICalendar/UICalendar.vue'

const props = defineProps(UICalendarDefaultProps)
const emit = defineEmits<UICalendarEmits>()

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
} = useUICalendarLogic(props as UICalendarProps, emit)

const templateComponent = useTemplateComponent('UICalendar', UICalendarDefault)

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
