import { computed } from 'vue'
import type { KTextboxProps, KTextboxEmits } from '@katlux/toolkit/types'

export type { KTextboxProps, KTextboxEmits } from '@katlux/toolkit/types'

/**
 * KTextbox Logic Composable
 */
export function useKTextboxLogic(props: KTextboxProps, emit: KTextboxEmits) {
	const text = computed({
		get: () => props.modelValue ?? '',
		set: (value) => emit('update:modelValue', value),
	})

	const showClear = computed(() => {
		return !!props.showClear && text.value !== ''
	})

	const clear = () => {
		text.value = ''
	}

	return {
		text,
		showClear,
		clear,
	}
}

/**
 * Default props for KTextbox
 */
export const KTextboxDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	modelValue: {
		type: [String, Number],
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
	loading: {
		type: Boolean,
		default: false,
	},
	type: {
		type: String as import('vue').PropType<KTextboxProps['type']>,
		default: 'text',
		validator: (value: string) => {
			return ['text', 'password', 'email', 'url', 'tel', 'search', 'number'].includes(value)
		}
	},
	validation: {
		type: String as import('vue').PropType<KTextboxProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}
