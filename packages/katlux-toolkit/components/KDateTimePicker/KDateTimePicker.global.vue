<script lang="ts" setup>
import { useUIDateTimePickerLogic, KDateTimePickerDefaultProps, type KDateTimePickerProps } from './KDateTimePicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KDateTimePickerDefault from '@katlux/toolkit/templates/default/components/KDateTimePicker/KDateTimePicker.vue'

const props = defineProps(KDateTimePickerDefaultProps)

// Use the logic composable
const {
	_date,
	_time,
	maskedModel,
	calendarShow,
	calendarDay,
	textboxClicked,
	dateSelected,
	timeSelected,
} = useUIDateTimePickerLogic(props as KDateTimePickerProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KDateTimePicker', KDateTimePickerDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	maskedModel: maskedModel.value,
	calendarShow: calendarShow.value,
	_date: _date.value,
	_time: _time.value,
	calendarDay: calendarDay.value,
	format: props.format,
	timeFormat: props.timeFormat,
	timeStep: props.timeStep,
	calendarDefinedDays: props.calendarDefinedDays,
	calendarMarkedDays: props.calendarMarkedDays,
	textboxClicked,
	dateSelected,
	timeSelected,
}))

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }

</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
	@update:maskedModel="updateMaskedModel" 
	@update:calendarShow="updateCalendarShow"
)
</template>
