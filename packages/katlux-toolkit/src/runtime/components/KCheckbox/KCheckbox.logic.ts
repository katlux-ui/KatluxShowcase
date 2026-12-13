import { computed, type PropType, type Ref } from 'vue'
import type { KCheckboxProps } from '@katlux/toolkit/types'

export type { KCheckboxProps } from '@katlux/toolkit/types'

/**
 * KCheckbox Logic Composable
 * 
 * Contains all business logic for the KCheckbox component
 */
export function useKCheckboxLogic<T = unknown>(props: KCheckboxProps, model: Ref<T>) {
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
		type: [String, Number, Boolean, Object] as PropType<KCheckboxProps['value']>,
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
