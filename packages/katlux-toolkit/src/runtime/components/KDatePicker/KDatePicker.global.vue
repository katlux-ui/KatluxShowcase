<script lang="ts" setup>
import { useKDatePickerLogic, KDatePickerDefaultProps, type KDatePickerProps } from './KDatePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KDatePickerDefault from '../../presets/default/components/KDatePicker/KDatePicker.vue'

const props = defineProps(KDatePickerDefaultProps)

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
	(e: 'update:day', value: any): void
	(e: 'update:modelValue', value: any): void
	(e: 'update:isOpen', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}>()

// Use the logic composable
const {
	_date,
	maskedModel,
	calendarShow,
	calendarDay,
	effectiveMask,
	effectivePlaceholder,
	quickPresets,
	applyQuickPreset,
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
	effectiveMask: effectiveMask.value,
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
	placeholder: effectivePlaceholder.value,
	range: props.range,
	viewCount: props.viewCount,
	quickPresets,
	applyQuickPreset,
}))

const handleClear = () => {
	_date.value = props.range ? [] : ''
	maskedModel.value = ''
	emit('update:day', props.range ? [] : '')
	emit('update:modelValue', props.range ? [] : '')
}

const updateMaskedModel = (val: string) => { maskedModel.value = val }
const updateCalendarShow = (val: boolean) => { calendarShow.value = val }

// Wrap dateSelected to ensure reactivity
const handleDateSelected = (date: Date) => {
	dateSelected(date)
}

// Watch internal _date and emit updates
watch(_date, (newDate) => {
	if (Array.isArray(newDate)) {
		if (newDate.length === 2 && newDate[0] && newDate[1]) {
			const [s1, e1] = newDate
			const t1 = s1 instanceof Date ? s1.getTime() : new Date(s1).getTime()
			const t2 = e1 instanceof Date ? e1.getTime() : new Date(e1).getTime()

			let isDifferent = true
			if (Array.isArray(props.modelValue) && props.modelValue.length === 2) {
				const pt1 = props.modelValue[0] instanceof Date ? props.modelValue[0].getTime() : new Date(props.modelValue[0] || '').getTime()
				const pt2 = props.modelValue[1] instanceof Date ? props.modelValue[1].getTime() : new Date(props.modelValue[1] || '').getTime()
				if (t1 === pt1 && t2 === pt2) isDifferent = false
			}
			if (isDifferent) {
				emit('update:day', newDate)
				emit('update:modelValue', newDate)
			}
		}
	} else {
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
	@blur="emit('blur', $event)"
)
</template>
