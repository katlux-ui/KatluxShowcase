<script lang="ts" setup>
import { useKDateTimePickerLogic, KDateTimePickerDefaultProps, type KDateTimePickerProps } from './KDateTimePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KDateTimePickerDefault from '../../presets/default/components/KDateTimePicker/KDateTimePicker.vue'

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
} = useKDateTimePickerLogic(props as KDateTimePickerProps)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KDateTimePicker', KDateTimePickerDefault)

// Prepare props to pass to preset component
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
	:is="presetComponent" 
	v-bind="{ ...templateProps, ...$attrs }"
	@update:maskedModel="updateMaskedModel" 
	@update:calendarShow="updateCalendarShow"
)
</template>
