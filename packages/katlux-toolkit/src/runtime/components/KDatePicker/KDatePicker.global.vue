<script lang="ts" setup>
import { useKDatePickerLogic, KDatePickerDefaultProps, type KDatePickerProps } from './KDatePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KDatePickerDefault from '../../presets/default/components/KDatePicker/KDatePicker.vue'

const props = defineProps(KDatePickerDefaultProps)

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
	(e: 'update:day', value: Date | string): void
	(e: 'update:modelValue', value: Date | string): void
	(e: 'update:isOpen', value: boolean): void
	(e: 'change', value: Date | string): void
	(e: 'blur', event: FocusEvent): void
}>()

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
	label: props.label,
	maskedModel: maskedModel.value,
	calendarShow: calendarShow.value,
	_date: _date.value,
	calendarDay: calendarDay.value,
	format: props.format,
	showClear: props.showClear,
	definedDays: props.definedDays,
	markedDays: props.markedDays,
	textboxClicked,
	onClear: handleClear,
	dateSelected: handleDateSelected,
	teleportTo: props.teleportTo,
	validation: props.validation,
	validationText: props.validationText,
	align: props.align,
	placeholder: props.placeholder,
}))

const handleClear = () => {
	_date.value = ''
	maskedModel.value = ''
	emit('update:day', '')
	emit('update:modelValue', '')
	emit('change', '')
}

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }

// Wrap dateSelected to ensure reactivity
const handleDateSelected = (date: Date) => {
	dateSelected(date)
}

// Watch internal _date and emit updates
watch(_date, (newDate) => {
	// Value comparison guard to avoid loops
	const d1 = (newDate && (newDate instanceof Date || typeof newDate === 'string')) 
		? (newDate instanceof Date ? newDate.getTime() : new Date(newDate).getTime()) 
		: 0
	const d2 = (props.modelValue && (props.modelValue instanceof Date || typeof props.modelValue === 'string')) 
		? (props.modelValue instanceof Date ? props.modelValue.getTime() : new Date(props.modelValue).getTime()) 
		: 0
	const d3 = (props.day && (props.day instanceof Date || typeof props.day === 'string')) 
		? (props.day instanceof Date ? props.day.getTime() : new Date(props.day).getTime()) 
		: 0
	
	if (d1 !== d2 && d1 !== d3) {
		emit('update:day', newDate)
		emit('update:modelValue', newDate)
		emit('change', newDate)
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
	@blur="emit('blur', $event)"
)
</template>
