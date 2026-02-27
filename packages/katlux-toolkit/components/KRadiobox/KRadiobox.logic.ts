export interface KRadioboxProps {
	label?: string
	value?: string
	disabled?: boolean
}

export const KRadioboxDefaultProps = {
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

export function useUIRadioboxLogic(props: KRadioboxProps, model: any) {
	return {
		// Pass-through props that don't need transformation
		label: props.label,
		value: props.value,
		disabled: props.disabled,
	}
}
