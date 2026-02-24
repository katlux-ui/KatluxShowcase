<script lang="ts" setup>
import { useUIDatePickerLogic, KDatePickerDefaultProps, type KDatePickerProps } from './KDatePicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KDatePickerDefault from '@katlux/toolkit/templates/default/components/KDatePicker/KDatePicker.vue'

const props = defineProps(KDatePickerDefaultProps)

// Use the logic composable
const {
	_date,
	maskedModel,
	calendarShow,
	calendarDay,
	textboxClicked,
	dateSelected,
} = useUIDatePickerLogic(props as KDatePickerProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KDatePicker', KDatePickerDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	maskedModel: maskedModel.value,
	calendarShow: calendarShow.value,
	_date: _date.value,
	calendarDay: calendarDay.value,
	format: props.format,
	calendarDefinedDays: props.calendarDefinedDays,
	calendarMarkedDays: props.calendarMarkedDays,
	textboxClicked,
	dateSelected: handleDateSelected
}))

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }

// Wrap dateSelected to ensure reactivity
const handleDateSelected = (date: Date) => {
	dateSelected(date)
}

</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
	@update:maskedModel="updateMaskedModel" 
	@update:calendarShow="updateCalendarShow"
)
</template>
