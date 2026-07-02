import { computed } from 'vue'

export interface KTextareaProps {
	label?: string
	modelValue: string
	placeholder?: string
	rows?: number
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KTextareaEmits {
	(e: 'update:modelValue', value: string): void
}

/**
 * KTextarea Logic Composable
 */
export function useKTextareaLogic(props: KTextareaProps, emit: KTextareaEmits) {
	const text = computed({
		get: () => props.modelValue,
		set: (value) => emit('update:modelValue', value),
	})

	return {
		text,
	}
}

/**
 * Default props for KTextarea
 */
export const KTextareaDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	modelValue: {
		type: String,
		required: true,
	},
	placeholder: {
		type: String,
		default: '',
	},
	rows: {
		type: Number,
		default: 4,
	},
	validation: {
		type: String as import('vue').PropType<KTextareaProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}
