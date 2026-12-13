import type { PropType, Ref } from 'vue'
import type { KRadioboxProps } from '@katlux/toolkit/types'

export type { KRadioboxProps } from '@katlux/toolkit/types'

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
		type: String as PropType<KRadioboxProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

export function useKRadioboxLogic<T = unknown>(props: KRadioboxProps, _model?: Ref<T>) {
	return {
		// Pass-through props that don't need transformation
		label: props.label,
		value: props.value,
		disabled: props.disabled,
	}
}
