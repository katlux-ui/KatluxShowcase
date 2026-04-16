export interface KRadioboxProps {
	label?: string
	value?: string
	disabled?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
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
	validation: {
		type: String as import('vue').PropType<KRadioboxProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

export function useKRadioboxLogic(props: KRadioboxProps, model: any) {
	return {
		// Pass-through props that don't need transformation
		label: props.label,
		value: props.value,
		disabled: props.disabled,
	}
}
