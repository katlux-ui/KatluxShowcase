import type { ADataProvider } from '@katlux/providers'
import { type PropType } from 'vue'

// Reuse the type if imported from KCombobox or define here.
// Since KCombobox types are not exported conveniently or might change, redefining for clarity.
export interface KTreePickerProps {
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
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export const KTreePickerDefaultProps = {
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
	validation: {
		type: String as PropType<KTreePickerProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

import { useKComboboxLogic, type KComboboxProps } from '../KCombobox/KCombobox.logic'

export function useKTreePickerLogic(props: KTreePickerProps, emit: any) {
	// Reuse KCombobox logic for dropdown state and selection management
	// We cast props because KTreePickerProps is a superset of KComboboxProps (mostly)
	// or compatible enough for the logic we need.

	// If valueField is not explicitly provided, we use idKey as fallback for picker
	const logicProps = {
		...props,
		valueField: props.valueField || props.idKey
	}

	const comboboxLogic = useKComboboxLogic(logicProps as unknown as KComboboxProps, emit)

	return {
		...comboboxLogic
	}
}
