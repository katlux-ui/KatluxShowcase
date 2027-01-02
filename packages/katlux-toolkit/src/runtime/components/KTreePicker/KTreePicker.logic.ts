import type { ADataProvider } from '@katlux/providers'
import type { PropType } from 'vue'
import type { KComboboxEmits, KComboboxProps, KTreePickerProps } from '@katlux/toolkit/types'
import { useKComboboxLogic } from '../KCombobox/KCombobox.logic'

export type { KTreePickerProps, KTreePickerEmits, IKTreePickerPresetRef } from '@katlux/toolkit/types'

export const KTreePickerDefaultProps = {
	searchtext: {
		type: String,
		default: '',
	},
	expandedNodes: {
		type: [Object, Array] as PropType<Set<string | number> | (string | number)[]>,
		default: undefined,
	},
	label: {
		type: String,
		default: '',
	},
	modelValue: {
		type: [Object, Array, Number, String] as PropType<KTreePickerProps['modelValue']>,
		default: null
	},
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true
	},
	labelField: {
		type: String,
		required: true
	},
	valueField: {
		type: String,
		default: null
	},
	placeholder: {
		type: String,
		default: 'Select...'
	},
	disabled: {
		type: Boolean,
		default: false
	},
	closeOnSelect: {
		type: Boolean,
		default: true // Default to true for picker
	},
	idKey: {
		type: String,
		default: 'id'
	},
	parentKey: {
		type: String,
		default: 'parentId'
	},
	iconField: {
		type: String,
		default: undefined
	},
	loading: {
		type: Boolean,
		default: false
	},
	multiSelect: {
		type: Boolean,
		default: false
	},
	searchbox: {
		type: Boolean,
		default: false
	},
	searchPlaceholder: {
		type: String,
		default: 'Search...'
	},
	validation: {
		type: String as PropType<KTreePickerProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	},
	isOptionsOpen: {
		type: Boolean,
		default: undefined
	},
	fullWidth: {
		type: Boolean,
		default: true
	},
	virtualScroll: {
		type: Boolean,
		default: false
	},
	itemHeight: {
		type: Number,
		default: 32
	},
	viewportHeight: {
		type: Number,
		default: 300
	},
	buffer: {
		type: Number,
		default: 5
	}
}

export function useKTreePickerLogic(props: KTreePickerProps, emit: KComboboxEmits) {
	// Use a Proxy to forward all property accesses to the original reactive props object.
	// This keeps watchers in useKComboboxLogic live and reactive, while intercepting
	// 'valueField' to apply the idKey fallback without breaking reactivity.
	const effectiveProps = new Proxy(props, {
		get(target, key) {
			if (key === 'valueField') return target.valueField || target.idKey
			return Reflect.get(target, key)
		}
	})

	const comboboxLogic = useKComboboxLogic(effectiveProps as unknown as KComboboxProps, emit)

	return {
		...comboboxLogic
	}
}
