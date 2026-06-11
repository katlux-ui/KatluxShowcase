import { computed, watch, type PropType } from 'vue'
import type { ADataProvider } from '@katlux/providers'

export type CompositeInputType = 'textbox' | 'textarea' | 'maskedtextbox' | 'combobox' | 'datepicker' | 'datetimepicker' | 'hourpicker'
export type SelectionSide = 'left' | 'right'

export interface ICompositeItem {
	selection: any
	value: any
}

export interface KCompositeInputProps {
	selectionValue: any
	inputValue: any
	modelValue?: ICompositeItem[]
	dataProvider: ADataProvider
	type?: CompositeInputType
	selectionSide?: SelectionSide
	inputType?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | 'number'
	mask?: string
	labelField?: string
	valueField?: string
	placeholder?: string
	inputPlaceholder?: string
	searchbox?: boolean
	showClear?: boolean
	teleportTo?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KCompositeInputEmits {
	(e: 'update:selectionValue', value: any): void
	(e: 'update:inputValue', value: any): void
	(e: 'update:modelValue', value: ICompositeItem[]): void
}

export const KCompositeInputDefaultProps = {
	selectionValue: {
		type: [String, Number, Object, Array],
		default: null,
	},
	inputValue: {
		type: [String, Number, Object, Array],
		default: '',
	},
	modelValue: {
		type: Array as PropType<ICompositeItem[]>,
		default: () => [],
	},
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true,
	},
	type: {
		type: String as PropType<CompositeInputType>,
		default: 'textbox',
	},
	selectionSide: {
		type: String as PropType<SelectionSide>,
		default: 'left',
	},
	inputType: {
		type: String as PropType<KCompositeInputProps['inputType']>,
		default: 'text',
	},
	mask: {
		type: String,
		default: '',
	},
	labelField: {
		type: String,
		default: 'label',
	},
	valueField: {
		type: String,
		default: 'value',
	},
	placeholder: {
		type: String,
		default: 'Select...',
	},
	inputPlaceholder: {
		type: String,
		default: '',
	},
	searchbox: {
		type: Boolean,
		default: false,
	},
	showClear: {
		type: Boolean,
		default: false,
	},
	teleportTo: {
		type: String,
		default: undefined,
	},
	validation: {
		type: String as PropType<KCompositeInputProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

export function useKCompositeInputLogic(props: KCompositeInputProps, emit: KCompositeInputEmits) {
	const getSelectionKey = (selection: any) => {
		if (selection && typeof selection === 'object' && props.valueField) {
			return selection[props.valueField]
		}
		return selection
	}

	// Resolve primitive key to full object for KCombobox display
	const resolvedSelectionItem = computed(() => {
		if (props.selectionValue === null || props.selectionValue === undefined) return null
		if (typeof props.selectionValue === 'object') return props.selectionValue

		if (props.dataProvider && typeof props.dataProvider === 'object') {
			// Handle ADataProvider
			const provider = props.dataProvider as any
			const data = provider.allData?.value || provider.pageData?.value || []
			return data.find((item: any) => getSelectionKey(item) === props.selectionValue) || props.selectionValue
		}
		return props.selectionValue
	})

	const internalSelectionValue = computed({
		get: () => resolvedSelectionItem.value,
		set: (val) => {
			const key = getSelectionKey(val)
			emit('update:selectionValue', key)
		},
	})

	const internalInputValue = computed({
		get: () => props.inputValue,
		set: (val) => {
			emit('update:inputValue', val)
			updateModelValue(props.selectionValue, val)
		},
	})

	// Sync inputValue when selectionValue changes
	watch(() => props.selectionValue, (newSelection) => {
		const newKey = getSelectionKey(newSelection)
		if (newKey !== undefined && newKey !== null) {
			const existingItem = props.modelValue?.find(item => {
				const itemKey = getSelectionKey(item.selection)
				return JSON.stringify(itemKey) === JSON.stringify(newKey) || itemKey === newKey
			})

			if (existingItem) {
				emit('update:inputValue', existingItem.value)
			} else {
				// Important: For date/time pickers, we might want to emit null instead of ''
				const defaultValue = props.type?.includes('picker') ? null : ''
				emit('update:inputValue', defaultValue)
			}
		}
	})

	function updateModelValue(selection: any, value: any) {
		const selectionKey = getSelectionKey(selection)
		if (selectionKey === undefined || selectionKey === null) return

		const currentModel = [...(props.modelValue || [])]
		const index = currentModel.findIndex(item => {
			const itemKey = getSelectionKey(item.selection)
			return JSON.stringify(itemKey) === JSON.stringify(selectionKey) || itemKey === selectionKey
		})

		if (index !== -1) {
			currentModel[index] = { ...currentModel[index], value }
		} else {
			currentModel.push({ selection, value })
		}

		emit('update:modelValue', currentModel)
	}

	const selectionProps = computed(() => ({
		modelValue: internalSelectionValue.value,
		'onUpdate:modelValue': (val: any) => internalSelectionValue.value = val,
		dataProvider: props.dataProvider,
		labelField: props.labelField,
		valueField: props.valueField,
		placeholder: props.placeholder,
		searchbox: props.searchbox,
		closeOnSelect: true,
		teleportTo: props.teleportTo,
	}))

	const inputProps = computed(() => ({
		modelValue: props.inputValue,
		'onUpdate:modelValue': (val: any) => internalInputValue.value = val,
		placeholder: props.inputPlaceholder || '',
		type: props.inputType,
		mask: props.mask,
		showClear: props.showClear,
	}))

	return {
		internalSelectionValue,
		internalInputValue,
		selectionProps,
		inputProps,
		resolvedSelectionItem
	}
}
