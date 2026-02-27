import { computed, type PropType } from 'vue'

export interface KCheckboxProps {
	disabled?: boolean
	value?: any
}

/**
 * KCheckbox Logic Composable
 * 
 * Contains all business logic for the KCheckbox component
 */
export function useUICheckboxLogic(props: KCheckboxProps, model: any) {
	const isDisabled = computed(() => props.disabled)
	const checkboxValue = computed(() => props.value)

	return {
		isDisabled,
		checkboxValue,
		model,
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
}
