<template lang="pug">
.KDatePicker(ref="activatorRef")
	label.k-input-label(v-if="label") {{ label }}
	KMaskTextbox(
		v-model="maskedModel" 
		:key="maskedModel" 
		:mask="effectiveMask || format" 
		:placeholder="placeholder || (effectiveMask || format)" 
		@click.stop="textboxClicked" 
		:showClear="showClear" 
		@clear="onClear"
		@blur="emit('blur', $event)"
		:validation="validation"
		:validationText="validationText"
	)
	KDropdown(v-model:isOpen="calendarShow" :anchorEl="activatorRef" :teleportTo="teleportTo" :align="align")
		.k-datepicker-dropdown-content(:class="{ 'is-range': range }")
			.k-datepicker-presets(v-if="range && quickPresets && quickPresets.length > 0")
				button.k-datepicker-preset-btn(
					v-for="preset in quickPresets"
					:key="preset.id"
					type="button"
					@click="applyQuickPreset ? applyQuickPreset(preset.id) : null"
				) {{ t(preset.label) }}
			.k-datepicker-calendar
				KCalendar(
					view="month" 
					:viewCount="viewCount || 1" 
					:day="calendarDay" 
					:selectedDay="_date" 
					:range="range"
					@dayClicked="dateSelected" 
					:definedDays="definedDays" 
					:markedDays="markedDays"
					:min="min"
					:max="max"
				)
</template>

<script lang="ts" setup>
import { computed, watch, ref } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import type {
	IMarkedDay,
	IDefinedDay,
	IDatePickerQuickPreset,
} from '@katlux/toolkit/types'

const { t } = useKatluxI18n()
const activatorRef = ref<HTMLElement | null>(null)

const props = defineProps<{
	label?: string
	maskedModel: string
	calendarShow: boolean
	_date: Date | string | (Date | string | null)[]
	calendarDay: Date | string
	format: string
	effectiveMask?: string
	showClear: boolean
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	min?: Date | string | null
	max?: Date | string | null
	textboxClicked: () => void
	onClear?: () => void
	dateSelected: (date: Date) => void
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | null | 'error'
	validationText?: string
	align?: 'left' | 'right'
	range?: boolean
	viewCount?: number
	quickPresets?: IDatePickerQuickPreset[]
	applyQuickPreset?: (id: string) => void
}>()

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}>()

const maskedModel = computed({
	get: () => props.maskedModel,
	set: (value) => emit('update:maskedModel', value)
})

const calendarShow = computed({
	get: () => props.calendarShow,
	set: (value) => emit('update:calendarShow', value)
})

// Debug: watch prop changes
watch(() => props.maskedModel, (_newVal) => {
})
</script>

<style lang="scss" scoped>
.k-datepicker-dropdown-content {
	display: flex;
	flex-direction: row;

	&.is-range {
		gap: var(--grid-gap, 16px);
		padding: var(--gap-sm, 8px);
	}

	.k-datepicker-presets {
		display: flex;
		flex-direction: column;
		gap: 4px;
		border-right: 1px solid var(--border-color-light);
		padding-right: var(--gap-sm, 8px);
		min-width: 110px;

		.k-datepicker-preset-btn {
			background: transparent;
			border: none;
			padding: 6px 10px;
			text-align: left;
			font-size: var(--font-size-sm, 13px);
			color: var(--font-color-primary);
			border-radius: var(--border-radius-sm, 4px);
			cursor: pointer;
			transition: all 0.2s ease;
			white-space: nowrap;

			&:hover {
				background-color: var(--border-color-light);
				color: var(--font-color-heading);
			}

			&:focus-visible {
				outline: 2px solid var(--primary-500);
			}
		}
	}
}
</style>
