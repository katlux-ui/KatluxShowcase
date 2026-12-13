import { computed, watch, isRef, type PropType } from 'vue'
import type { ADataProvider, TDataRow } from '@katlux/providers'
import type {
	CompositeInputType,
	SelectionSide,
	ICompositeItem,
	ICompositeInputConfig,
	IDataProviderLike,
	KCompositeInputProps,
	KCompositeInputEmits
} from '@katlux/toolkit/types'

export type {
	CompositeInputType,
	SelectionSide,
	ICompositeItem,
	ICompositeInputConfig,
	KCompositeInputProps,
	KCompositeInputEmits
} from '@katlux/toolkit/types'

export const KCompositeInputDefaultProps = {
	label: {
		type: String,
		default: '',
	},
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
	inputFormat: {
		type: String,
		default: undefined,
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
	},
	inputConfigField: {
		type: String,
		default: 'inputConfig',
	},
	validateAll: {
		type: Boolean,
		default: false,
	},
	singleValue: {
		type: Boolean,
		default: false,
	},
}

export function useKCompositeInputLogic(props: KCompositeInputProps, emit: KCompositeInputEmits) {
	const getSelectionKey = (selection: unknown): unknown => {
		if (selection && typeof selection === 'object' && props.valueField) {
			return (selection as Record<string, unknown>)[props.valueField]
		}
		return selection
	}

	const unwrapRows = (val: IDataProviderLike['rowMap']): TDataRow[] => {
		const unwrapped = isRef(val)
			? val.value
			: (val && typeof val === 'object' && 'value' in val)
				? (val as { value?: readonly unknown[] }).value
				: val
		return Array.isArray(unwrapped) ? (unwrapped as TDataRow[]) : []
	}

	const getProviderItems = (): TDataRow[] => {
		const provider = props.dataProvider as IDataProviderLike | undefined
		if (!provider || typeof provider !== 'object') return []
		const pageData = unwrapRows(provider.pageData)
		if (pageData.length > 0) return pageData
		const rowMap = unwrapRows(provider.rowMap)
		if (rowMap.length > 0) return rowMap
		return unwrapRows(provider.allData)
	}

	// Resolve primitive key to full object for KCombobox display
	const resolvedSelectionItem = computed(() => {
		if (props.selectionValue === null || props.selectionValue === undefined) return null
		if (typeof props.selectionValue === 'object') return props.selectionValue

		if (props.dataProvider && typeof props.dataProvider === 'object') {
			return getProviderItems().find((item) => getSelectionKey(item) === props.selectionValue) || props.selectionValue
		}
		return props.selectionValue
	})

	/**
	 * Resolves the input configuration for the currently selected item.
	 * Merges per-item inputConfig with component-level prop defaults.
	 */
	const resolvedInputConfig = computed<ICompositeInputConfig>(() => {
		const configField = props.inputConfigField || 'inputConfig'
		const selectedItem = resolvedSelectionItem.value

		// Extract per-item config if available
		const rawItemConfig = (selectedItem && typeof selectedItem === 'object')
			? (selectedItem as Record<string, unknown>)[configField]
			: undefined
		const itemConfig: ICompositeInputConfig = (rawItemConfig && typeof rawItemConfig === 'object')
			? { ...(rawItemConfig as ICompositeInputConfig) }
			: {}

		// Merge with component-level defaults (per-item config takes priority)
		return {
			type: itemConfig.type ?? props.type ?? 'textbox',
			inputType: itemConfig.inputType ?? props.inputType ?? 'text',
			mask: itemConfig.mask ?? props.mask ?? '',
			placeholder: itemConfig.placeholder ?? props.inputPlaceholder ?? '',
			showClear: itemConfig.showClear ?? props.showClear ?? false,
			inputDataProvider: itemConfig.inputDataProvider ?? undefined,
			inputLabelField: itemConfig.inputLabelField ?? props.labelField ?? 'label',
			inputValueField: itemConfig.inputValueField ?? props.valueField ?? 'value',
			inputSearchbox: itemConfig.inputSearchbox ?? false,
			inputFormat: itemConfig.inputFormat ?? props.inputFormat ?? undefined,
			validation: itemConfig.validation ?? props.validation ?? null,
			validationText: itemConfig.validationText ?? props.validationText ?? '',
		}
	})

	const resolvedValidation = computed(() => {
		if (props.validateAll) {
			const data = getProviderItems()
			const configField = props.inputConfigField || 'inputConfig'
			
			// Prioritize active selection's validation if it has an error or warning
			const activeConfig = resolvedInputConfig.value
			if (activeConfig.validation && activeConfig.validation !== 'success') {
				return activeConfig.validation
			}
			
			// Check all other items in the dataProvider for error/warning states
			for (const item of data) {
				const itemConfig = (item && typeof item === 'object' ? item[configField] : null) as ICompositeInputConfig | null | undefined
				if (itemConfig && itemConfig.validation && itemConfig.validation !== 'success') {
					return itemConfig.validation
				}
			}
			
			// Fall back to success if any is success
			if (activeConfig.validation === 'success') {
				return 'success'
			}
			for (const item of data) {
				const itemConfig = (item && typeof item === 'object' ? item[configField] : null) as ICompositeInputConfig | null | undefined
				if (itemConfig && itemConfig.validation === 'success') {
					return 'success'
				}
			}
		}
		
		// Default validation behavior (validateAll = false)
		return resolvedInputConfig.value.validation || props.validation || null
	})

	const resolvedValidationText = computed(() => {
		if (props.validateAll) {
			const data = getProviderItems()
			const configField = props.inputConfigField || 'inputConfig'
			
			// Prioritize active selection's validation text if it is in error/warning
			const activeConfig = resolvedInputConfig.value
			if (activeConfig.validation && activeConfig.validation !== 'success') {
				return activeConfig.validationText || ''
			}
			
			// Check other items
			for (const item of data) {
				const itemConfig = (item && typeof item === 'object' ? item[configField] : null) as ICompositeInputConfig | null | undefined
				if (itemConfig && itemConfig.validation && itemConfig.validation !== 'success') {
					return itemConfig.validationText || ''
				}
			}
			
			if (activeConfig.validation === 'success') {
				return activeConfig.validationText || ''
			}
			for (const item of data) {
				const itemConfig = (item && typeof item === 'object' ? item[configField] : null) as ICompositeInputConfig | null | undefined
				if (itemConfig && itemConfig.validation === 'success') {
					return itemConfig.validationText || ''
				}
			}
		}
		
		return resolvedInputConfig.value.validationText || props.validationText || ''
	})

	const internalSelectionValue = computed<unknown>({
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
			} else if (!props.singleValue) {
				// For date/time pickers, emit null instead of ''
				const resolvedType = resolvedInputConfig.value.type
				const defaultValue = resolvedType?.includes('picker') ? null : ''
				emit('update:inputValue', defaultValue)
			} else if (props.inputValue !== null && props.inputValue !== '') {
				updateModelValue(newSelection, props.inputValue)
			}
		}
	})

	function updateModelValue(selection: unknown, value: unknown) {
		const selectionKey = getSelectionKey(selection)
		if (selectionKey === undefined || selectionKey === null) return

		if (props.singleValue) {
			emit('update:modelValue', [{ selection, value }])
			return
		}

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
		'onUpdate:modelValue': (val: unknown) => { internalSelectionValue.value = val },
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
		'onUpdate:modelValue': (val: unknown) => { internalInputValue.value = val },
		placeholder: resolvedInputConfig.value.placeholder,
		type: resolvedInputConfig.value.inputType,
		mask: resolvedInputConfig.value.mask,
		showClear: resolvedInputConfig.value.showClear,
	}))

	return {
		internalSelectionValue,
		internalInputValue,
		selectionProps,
		inputProps,
		resolvedSelectionItem,
		resolvedInputConfig,
		resolvedValidation,
		resolvedValidationText
	}
}
