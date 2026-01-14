import { computed } from 'vue'

export interface UITextboxProps {
	modelValue: string
	placeholder: string
	showClear?: boolean
}

export interface UITextboxEmits {
	(e: 'update:modelValue', value: string): void
}

/**
 * UITextbox Logic Composable
 */
export function useUITextboxLogic(props: UITextboxProps, emit: UITextboxEmits) {
	const text = computed({
		get: () => props.modelValue,
		set: (value) => emit('update:modelValue', value),
	})

	const showClearIcon = computed(() => {
		return props.showClear && text.value !== ''
	})

	const clear = () => {
		text.value = ''
	}

	return {
		text,
		showClearIcon,
		clear,
	}
}

/**
 * Default props for UITextbox
 */
export const UITextboxDefaultProps = {
	modelValue: {
		type: String,
		required: true,
	},
	placeholder: {
		type: String,
		default: '',
	},
	showClear: {
		type: Boolean,
		default: false,
	},
}
