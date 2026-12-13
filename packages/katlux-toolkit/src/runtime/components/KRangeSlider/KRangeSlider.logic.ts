import { computed, type PropType, type Ref } from 'vue'
import type { KRangeSliderProps } from '@katlux/toolkit/types'

export type { KRangeSliderProps } from '@katlux/toolkit/types'

/**
 * KRangeSlider Logic Composable
 * 
 * Contains all business logic for the KRangeSlider component
 */
export function useKRangeSliderLogic(
	props: KRangeSliderProps,
	minModel?: Readonly<Ref<number | undefined>>,
	maxModel?: Readonly<Ref<number | undefined>>
) {
	// Computed properties for range bounds
	const rangeMin = computed(() => props.min ?? 0)
	const rangeMax = computed(() => props.max ?? 100)
	const rangeStep = computed(() => props.step ?? 1)
	const isDisabled = computed(() => props.disabled ?? false)

	// Computed properties for current values
	const currentMinValue = computed(() => {
		const val = minModel?.value ?? props.modelValue?.[0] ?? props.minValue ?? rangeMin.value
		const effectiveMax = maxModel?.value ?? props.modelValue?.[1] ?? props.maxValue
		// Ensure min doesn't exceed max
		if (effectiveMax !== undefined && val > effectiveMax) {
			return effectiveMax
		}
		return Math.max(rangeMin.value, Math.min(val, rangeMax.value))
	})

	const currentMaxValue = computed(() => {
		const val = maxModel?.value ?? props.modelValue?.[1] ?? props.maxValue ?? rangeMax.value
		const effectiveMin = minModel?.value ?? props.modelValue?.[0] ?? props.minValue
		// Ensure max doesn't go below min
		if (effectiveMin !== undefined && val < effectiveMin) {
			return effectiveMin
		}
		return Math.max(rangeMin.value, Math.min(val, rangeMax.value))
	})

	// Calculate percentages for positioning
	const minPercent = computed(() => {
		const range = rangeMax.value - rangeMin.value
		return range > 0 ? ((currentMinValue.value - rangeMin.value) / range) * 100 : 0
	})

	const maxPercent = computed(() => {
		const range = rangeMax.value - rangeMin.value
		return range > 0 ? ((currentMaxValue.value - rangeMin.value) / range) * 100 : 100
	})

	return {
		rangeMin,
		rangeMax,
		rangeStep,
		isDisabled,
		currentMinValue,
		currentMaxValue,
		minPercent,
		maxPercent,
	}
}

/**
 * Default props for KRangeSlider
 */
export const KRangeSliderDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	min: {
		type: Number,
		default: 0,
	},
	max: {
		type: Number,
		default: 100,
	},
	step: {
		type: Number,
		default: 1,
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	minValue: {
		type: Number,
		default: undefined,
	},
	maxValue: {
		type: Number,
		default: undefined,
	},
	modelValue: {
		type: Array as PropType<[number, number] | number[]>,
		default: undefined,
	},
}
