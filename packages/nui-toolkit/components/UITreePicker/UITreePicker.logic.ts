import type { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'

// Reuse the type if imported from UICombobox or define here.
// Since UICombobox types are not exported conveniently or might change, redefining for clarity.
export interface UITreePickerProps {
	// UICombobox props
	modelValue?: any
	dataProvider: ADataProvider
	labelField: string
	placeholder?: string
	disabled?: boolean
	closeOnSelect?: boolean

	// UITree specific props
	idKey?: string
	parentKey?: string
	iconField?: string
	loading?: boolean
	multiSelect?: boolean
	searchbox?: boolean
}

export const UITreePickerDefaultProps = {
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
	}
}

import { useUIComboboxLogic, type UIComboboxProps } from '../UICombobox/UICombobox.logic'

export function useUITreePickerLogic(props: UITreePickerProps, emit: any) {
	// Reuse UICombobox logic for dropdown state and selection management
	// We cast props because UITreePickerProps is a superset of UIComboboxProps (mostly)
	// or compatible enough for the logic we need.
	const comboboxLogic = useUIComboboxLogic(props as unknown as UIComboboxProps, emit)

	return {
		...comboboxLogic
	}
}
