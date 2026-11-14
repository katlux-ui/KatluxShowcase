import type { ADataProvider } from '@katlux/providers'
import { type PropType } from 'vue'

// Reuse the type if imported from KCombobox or define here.
// Since KCombobox types are not exported conveniently or might change, redefining for clarity.
export interface KTreePickerProps {
	label?: string
	// KCombobox props
	modelValue?: any
	dataProvider: ADataProvider
	labelField: string
	valueField?: string
	placeholder?: string
	disabled?: boolean
	closeOnSelect?: boolean

	// KTree specific props
	idKey?: string
	parentKey?: string
	iconField?: string
	loading?: boolean
	multiSelect?: boolean
	searchbox?: boolean
	searchPlaceholder?: string
	searchtext?: string
	expandedNodes?: Set<string | number> | (string | number)[]
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	isOptionsOpen?: boolean
	fullWidth?: boolean
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}

export const KTreePickerDefaultProps = {
	searchtext: {
		type: String,
		default: '',
	},
	expandedNodes: {
		type: [Object, Array] as PropType<any>,
		default: undefined,
	},
	label: {
		type: String,
		default: '',
	},
	modelValue: {
		type: [Object, Array, Number, String] as PropType<any>,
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

import { useKComboboxLogic, type KComboboxProps } from '../KCombobox/KCombobox.logic'
import { createLegacyEventEmitter } from '../../utils/deprecation'

export function useKTreePickerLogic(props: KTreePickerProps, emit: any) {
	const emitWithLegacy = createLegacyEventEmitter('KTreePicker', emit)

	// Use a Proxy to forward all property accesses to the original reactive props object.
	// This keeps watchers in useKComboboxLogic live and reactive, while intercepting
	// 'valueField' to apply the idKey fallback without breaking reactivity.
	const effectiveProps = new Proxy(props, {
		get(target, key) {
			if (key === 'valueField') return target.valueField || target.idKey
			return (target as any)[key]
		}
	})

	const wrappedEmit = (event: string, ...args: any[]) => {
		if (event === 'update:modelValue') {
			emitWithLegacy('update:modelValue', ['change'], args[0])
			return
		}
		emit?.(event, ...args)
	}

	const comboboxLogic = useKComboboxLogic(effectiveProps as unknown as KComboboxProps, wrappedEmit as any)

	return {
		...comboboxLogic
	}
}
