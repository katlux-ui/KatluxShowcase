import { computed } from 'vue'

export interface KTextboxProps {
	modelValue?: string
	placeholder?: string
	showClear?: boolean
	type?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | 'number'
}

export interface KTextboxEmits {
	(e: 'update:modelValue', value: string): void
}

/**
 * KTextbox Logic Composable
 */
export function useKTextboxLogic(props: KTextboxProps, emit: KTextboxEmits) {
	const text = computed({
		get: () => props.modelValue ?? '',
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
 * Default props for KTextbox
 */
export const KTextboxDefaultProps = {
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
	type: {
		type: String as import('vue').PropType<KTextboxProps['type']>,
		default: 'text',
		validator: (value: string) => {
			return ['text', 'password', 'email', 'url', 'tel', 'search', 'number'].includes(value)
		}
	}
}
