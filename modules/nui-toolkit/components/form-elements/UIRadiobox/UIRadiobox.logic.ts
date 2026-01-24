export interface UIRadioboxProps {
	label?: string
	value?: string
	disabled?: boolean
}

export const UIRadioboxDefaultProps = {
	label: {
		type: String,
	},
	value: {
		type: String,
	},
	disabled: {
		type: Boolean,
		default: false,
	},
}

export function useUIRadioboxLogic(props: UIRadioboxProps, model: any) {
	return {
		// Pass-through props that don't need transformation
		label: props.label,
		value: props.value,
		disabled: props.disabled,
	}
}
