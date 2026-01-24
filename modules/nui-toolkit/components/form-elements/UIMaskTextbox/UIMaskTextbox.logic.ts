import { computed } from 'vue'

export interface UIMaskTextboxProps {
	modelValue?: string
	placeholder?: string
	showClear?: boolean
	mask: string
}

export interface UIMaskTextboxEmits {
	(e: 'update:modelValue', value: string): void
}

export const UIMaskTextboxDefaultProps = {
	modelValue: {
		type: String,
		default: '',
	},
	placeholder: {
		type: String,
		default: '',
	},
	showClear: {
		type: Boolean,
		default: false,
	},
	mask: {
		type: String,
		required: true,
	},
}

export function useUIMaskTextboxLogic(props: UIMaskTextboxProps, emit: UIMaskTextboxEmits) {
	const text = computed({
		get: () => props.modelValue || '',
		set: (value) => emit('update:modelValue', value),
	})

	return {
		text,
	}
}
