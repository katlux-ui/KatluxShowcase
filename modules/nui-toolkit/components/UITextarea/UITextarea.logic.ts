import { computed } from 'vue'

export interface UITextareaProps {
	modelValue: string
	placeholder?: string
	rows?: number
}

export interface UITextareaEmits {
	(e: 'update:modelValue', value: string): void
}

/**
 * UITextarea Logic Composable
 */
export function useUITextareaLogic(props: UITextareaProps, emit: UITextareaEmits) {
	const text = computed({
		get: () => props.modelValue,
		set: (value) => emit('update:modelValue', value),
	})

	return {
		text,
	}
}

/**
 * Default props for UITextarea
 */
export const UITextareaDefaultProps = {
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
