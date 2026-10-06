import { computed, type PropType } from 'vue'

export interface KCheckboxProps {
	disabled?: boolean
	value?: any
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	label?: string
	idKey?: string
	indeterminate?: boolean
}

/**
 * KCheckbox Logic Composable
 * 
 * Contains all business logic for the KCheckbox component
 */
export function useKCheckboxLogic(props: KCheckboxProps, model: any) {
	const isDisabled = computed(() => props.disabled)
	const checkboxValue = computed(() => props.value)
	const label = computed(() => props.label)

	return {
		isDisabled,
		checkboxValue,
		model,
		label,
	}
}

/**
 * Default props for KCheckbox
 */
export const KCheckboxDefaultProps = {
	disabled: {
		type: Boolean,
		default: false,
	},
	value: {
		type: [String, Number, Boolean, Object] as PropType<any>,
		default: undefined,
	},
	validation: {
		type: String as PropType<KCheckboxProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	},
	label: {
		type: String,
		default: ''
	},
	idKey: {
		type: String,
		default: undefined
	},
	indeterminate: {
		type: Boolean,
		default: false
	}
}
