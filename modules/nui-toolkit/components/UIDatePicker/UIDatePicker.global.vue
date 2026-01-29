<script lang="ts" setup>
import { useUIDatePickerLogic, UIDatePickerDefaultProps, type UIDatePickerProps } from './UIDatePicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIDatePickerDefault from '@nui/toolkit/templates/default/components/UIDatePicker/UIDatePicker.vue'

const props = defineProps(UIDatePickerDefaultProps)

// Use the logic composable
const {
	_date,
	maskedModel,
	calendarShow,
	calendarDay,
	textboxClicked,
	dateSelected,
} = useUIDatePickerLogic(props as UIDatePickerProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UIDatePicker', UIDatePickerDefault)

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
