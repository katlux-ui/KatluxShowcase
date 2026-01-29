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
	calendarDefinedDays: props.calendarDefinedDays,
	calendarMarkedDays: props.calendarMarkedDays,
	textboxClicked,
	dateSelected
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
