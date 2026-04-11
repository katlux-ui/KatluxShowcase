<script lang="ts" setup>
import { useKDateTimePickerLogic, KDateTimePickerDefaultProps, type KDateTimePickerProps } from './KDateTimePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KDateTimePickerDefault from '../../presets/default/components/KDateTimePicker/KDateTimePicker.vue'

const props = defineProps(KDateTimePickerDefaultProps)

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
	(e: 'update:modelValue', value: Date | string): void
	(e: 'update:isOpen', value: boolean): void
}>()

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
	showClear: props.showClear,
	textboxClicked,
	onClear: handleClear,
	dateSelected,
	timeSelected,
	teleportTo: props.teleportTo
}))

const handleClear = () => {
	_date.value = ''
	_time.value = ''
	maskedModel.value = ''
}

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }

// Watch internal _date and emit update:modelValue
watch(_date, (newDate) => {
	if (!newDate) {
		if (props.modelValue || props.day) {
			emit('update:modelValue', '')
		}
		return
	}

	// Value comparison guard to avoid loops
	const d1 = newDate instanceof Date ? newDate.getTime() : new Date(newDate).getTime()
	const d2 = props.modelValue instanceof Date ? props.modelValue.getTime() : new Date(props.modelValue || '').getTime()
	const d3 = props.day instanceof Date ? props.day.getTime() : new Date(props.day || '').getTime()
	
	if (d1 !== d2 && d1 !== d3) {
		emit('update:modelValue', newDate)
	}
})

// Watch internal calendarShow and emit update:isOpen
watch(calendarShow, (newVal) => {
	emit('update:isOpen', newVal)
})

</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{ ...templateProps, ...$attrs }"
	@update:maskedModel="updateMaskedModel" 
	@update:calendarShow="updateCalendarShow"
)
</template>
