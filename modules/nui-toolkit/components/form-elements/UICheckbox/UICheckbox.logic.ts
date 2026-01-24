import { computed, type PropType } from 'vue'

export interface UICheckboxProps {
	disabled?: boolean
	value?: any
}

/**
 * UICheckbox Logic Composable
 * 
 * Contains all business logic for the UICheckbox component
 */
export function useUICheckboxLogic(props: UICheckboxProps, model: any) {
	const isDisabled = computed(() => props.disabled)
	const checkboxValue = computed(() => props.value)

	return {
		isDisabled,
		checkboxValue,
		model,
	}
}

/**
 * Default props for UICheckbox
 */
export const UICheckboxDefaultProps = {
	disabled: {
		type: Boolean,
		default: false,
	},
	value: {
		type: [String, Number, Boolean, Object] as PropType<any>,
		default: undefined,
	},
}
