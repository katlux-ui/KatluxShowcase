<script lang="ts" setup>
import { useKDatePickerLogic, KDatePickerDefaultProps, type KDatePickerProps } from './KDatePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KDatePickerDefault from '../../presets/default/components/KDatePicker/KDatePicker.vue'

const props = defineProps(KDatePickerDefaultProps)

// Use the logic composable
const {
	_date,
	maskedModel,
	calendarShow,
	calendarDay,
	textboxClicked,
	dateSelected,
} = useKDatePickerLogic(props as KDatePickerProps)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KDatePicker', KDatePickerDefault)

// Prepare props to pass to preset component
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
	:is="presetComponent" 
	v-bind="{ ...templateProps, ...$attrs }"
	@update:maskedModel="updateMaskedModel" 
	@update:calendarShow="updateCalendarShow"
)
</template>
