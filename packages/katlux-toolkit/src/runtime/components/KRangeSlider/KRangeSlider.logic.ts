import { computed, type PropType } from 'vue'

export interface KRangeSliderProps {
	label?: string
	min?: number
	max?: number
	step?: number
	disabled?: boolean
	minValue?: number
	maxValue?: number
}

/**
 * KRangeSlider Logic Composable
 * 
 * Contains all business logic for the KRangeSlider component
 */
export function useKRangeSliderLogic(props: KRangeSliderProps, minModel: any, maxModel: any) {
	// Computed properties for range bounds
	const rangeMin = computed(() => props.min ?? 0)
	const rangeMax = computed(() => props.max ?? 100)
	const rangeStep = computed(() => props.step ?? 1)
	const isDisabled = computed(() => props.disabled ?? false)

	// Computed properties for current values
	const currentMinValue = computed(() => {
		const val = minModel.value ?? props.minValue ?? rangeMin.value
		// Ensure min doesn't exceed max
		if (maxModel.value !== undefined && val > maxModel.value) {
			return maxModel.value
		}
		return Math.max(rangeMin.value, Math.min(val, rangeMax.value))
	})

	const currentMaxValue = computed(() => {
		const val = maxModel.value ?? props.maxValue ?? rangeMax.value
		// Ensure max doesn't go below min
		if (minModel.value !== undefined && val < minModel.value) {
			return minModel.value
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
}
