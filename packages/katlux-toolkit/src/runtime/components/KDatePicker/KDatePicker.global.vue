<script lang="ts" setup>
import { useKDatePickerLogic, KDatePickerDefaultProps, areDateValuesEqual } from './KDatePicker.logic'
import type { KDatePickerProps } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KDatePickerDefault from '../../presets/default/components/KDatePicker/KDatePicker.vue'

type TDatePickerEmitValue = Date | string | (Date | string | null)[]

const props = defineProps(KDatePickerDefaultProps)

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow' | 'update:isOpen', value: boolean): void
	(e: 'update:day' | 'update:modelValue', value: TDatePickerEmitValue): void
	(e: 'blur', event: FocusEvent): void
}>()

const emitDateValueUpdate = (val: TDatePickerEmitValue) => {
	emit('update:day', val)
	emit('update:modelValue', val)
}

// Use the logic composable
const {
	_date,
	maskedModel,
	calendarShow,
	calendarDay,
	calendarMin,
	calendarMax,
	effectiveMask,
	effectivePlaceholder,
	quickPresets,
	applyQuickPreset,
	textboxClicked,
	dateSelected,
	reconcileIncompleteRange,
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
	effectiveMask: effectiveMask.value,
	showClear: props.showClear,
	definedDays: props.definedDays,
	markedDays: props.markedDays,
	min: calendarMin.value,
	max: calendarMax.value,
	textboxClicked,
	onClear: handleClear,
	dateSelected: handleDateSelected,
	teleportTo: props.teleportTo,
	validation: props.validation,
	validationText: props.validationText,
	align: props.align,
	placeholder: effectivePlaceholder.value,
	range: props.range,
	viewCount: props.viewCount,
	quickPresets,
	applyQuickPreset,
}))

let suppressNextEmptyEmit = false

const handleClear = () => {
	const clearedVal = props.range ? [] : ''
	const willChange = props.range
		? !Array.isArray(_date.value) || _date.value.length > 0
		: _date.value !== ''
	if (willChange) {
		suppressNextEmptyEmit = true
		_date.value = clearedVal
	}
	maskedModel.value = ''
	emitDateValueUpdate(clearedVal)
}

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }
const handleBlur = (event: FocusEvent) => {
	if (!calendarShow.value) {
		reconcileIncompleteRange()
	}
	emit('blur', event)
}

// Wrap dateSelected to ensure reactivity
const handleDateSelected = (date: Date) => {
	dateSelected(date)
}

const isEmptyDateValue = (val: unknown): boolean => {
	if (val === null || val === undefined || val === '') return true
	if (Array.isArray(val)) return val.length === 0 || val.every(item => !item)
	return false
}

// Watch internal _date and emit updates
watch(_date, (newDate, oldDate) => {
	if (Array.isArray(newDate)) {
		if (isEmptyDateValue(newDate)) {
			if (suppressNextEmptyEmit) {
				suppressNextEmptyEmit = false
				return
			}
			const hadPropValue = !isEmptyDateValue(props.modelValue) || !isEmptyDateValue(props.day)
			const hadUncontrolledValue = props.modelValue === undefined && props.day === undefined && !isEmptyDateValue(oldDate)
			if (hadPropValue || hadUncontrolledValue) {
				emitDateValueUpdate([])
			}
			return
		}

		if (newDate.length === 2 && newDate[0] && newDate[1]) {
			if (!areDateValuesEqual(newDate, props.modelValue, props.valueMode, props.format) && !areDateValuesEqual(newDate, props.day, props.valueMode, props.format)) {
				emitDateValueUpdate(newDate)
			}
		}
	} else {
		if (isEmptyDateValue(newDate)) {
			if (suppressNextEmptyEmit) {
				suppressNextEmptyEmit = false
				return
			}
			const hadPropValue = !isEmptyDateValue(props.modelValue) || !isEmptyDateValue(props.day)
			const hadUncontrolledValue = props.modelValue === undefined && props.day === undefined && !isEmptyDateValue(oldDate)
			if (hadPropValue || hadUncontrolledValue) {
				emitDateValueUpdate(props.range ? [] : newDate)
			}
			return
		}

		if (!areDateValuesEqual(newDate, props.modelValue, props.valueMode, props.format) && !areDateValuesEqual(newDate, props.day, props.valueMode, props.format)) {
			emitDateValueUpdate(newDate)
		}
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
	@blur="handleBlur"
)
</template>
