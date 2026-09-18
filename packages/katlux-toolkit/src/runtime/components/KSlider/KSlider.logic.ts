import { computed, type PropType } from 'vue'

export interface KSliderProps {
	label?: string
	min?: number
	max?: number
	step?: number
	disabled?: boolean
	value?: number
	modelValue?: number
}

/**
 * KSlider Logic Composable
 * 
 * Contains all business logic for the KSlider component
 */
export function useKSliderLogic(props: KSliderProps, valueModel: any) {
	// Computed properties for range bounds
	const rangeMin = computed(() => props.min ?? 0)
	const rangeMax = computed(() => props.max ?? 100)
	const rangeStep = computed(() => props.step ?? 1)
	const isDisabled = computed(() => props.disabled ?? false)

	// Computed property for current value
	const currentValue = computed(() => {
		const val = valueModel?.value ?? props.modelValue ?? props.value ?? rangeMin.value
		return Math.max(rangeMin.value, Math.min(val, rangeMax.value))
	})

	// Calculate percentage for positioning
	const valuePercent = computed(() => {
		const range = rangeMax.value - rangeMin.value
		return range > 0 ? ((currentValue.value - rangeMin.value) / range) * 100 : 0
	})

	return {
		rangeMin,
		rangeMax,
		rangeStep,
		isDisabled,
		currentValue,
		valuePercent,
	}
}

/**
 * Default props for KSlider
 */
export const KSliderDefaultProps = {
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
	value: {
		type: Number,
		default: undefined,
	},
	modelValue: {
		type: Number,
		default: undefined,
	},
}
