import { computed } from 'vue'

export interface KTextareaProps {
	modelValue: string
	placeholder?: string
	rows?: number
}

export interface KTextareaEmits {
	(e: 'update:modelValue', value: string): void
}

/**
 * KTextarea Logic Composable
 */
export function useUITextareaLogic(props: KTextareaProps, emit: KTextareaEmits) {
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
}
