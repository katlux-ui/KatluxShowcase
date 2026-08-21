import type { ADataProvider } from '@katlux/providers'
import {
	EDataFilterOperator,
	type IDataFilter,
	type TDataRow,
} from '@katlux/providers'
import { ref, watch, computed, onMounted, unref, type PropType } from 'vue'

export type ComboboxItem = TDataRow

export interface KComboboxProps {
	label?: string
	dataProvider: ADataProvider
	closeOnSelect?: boolean
	disabled?: boolean
	multiSelect?: boolean
	maxSelectedDisplay?: number | string | false
	placeholder?: string
	searchbox?: boolean
	searchPlaceholder?: string
	visibleFields?: Array<String> | null
	labelField: string
	valueField?: string
	modelValue?: any // changed from ComboboxItem | ComboboxItem[] | null to any
	teleportTo?: string
	isOptionsOpen?: boolean
	fullWidth?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KComboboxEmits {
	(e: 'update:modelValue', value: any): void
	(e: 'update:isOptionsOpen', value: boolean): void
}

export const KComboboxDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true,
	},
	closeOnSelect: {
		type: Boolean,
		default: false,
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	multiSelect: {
		type: Boolean,
		default: false,
	},
	maxSelectedDisplay: {
		type: [Number, String, Boolean],
		default: false,
	},
	placeholder: {
		type: String,
		default: 'select',
	},
	searchbox: {
		type: Boolean,
		default: false,
	},
	searchPlaceholder: {
		type: String,
		default: 'Search...',
	},
	visibleFields: {
		type: Array as PropType<Array<String>>,
		default: null,
	},
	labelField: {
		type: String,
		required: true,
	},
	valueField: {
		type: String,
		default: null,
	},
	modelValue: {
		type: [Object, Array, String, Number] as PropType<any>,
		default: null,
	},
	teleportTo: {
		type: String as PropType<string>,
		default: undefined,
	},
	validation: {
		type: String as PropType<KComboboxProps['validation']>,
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
	}
}

export function useKComboboxLogic(props: KComboboxProps, emit: KComboboxEmits) {
	const selectedItems = ref<ComboboxItem[] | null>(null)
	const isOptionsOpen = ref(false)
	const searchtext = ref('')

	watch(() => props.isOptionsOpen, (newVal) => {
		if (newVal !== undefined && newVal !== isOptionsOpen.value) {
			isOptionsOpen.value = newVal
		}
	})

	function selectItem(option: ComboboxItem) {
		if (props.multiSelect) {
			if (isSelected(option)) {
				selectedItems.value =
					selectedItems.value?.filter(
						(item) => item[props.labelField] !== option[props.labelField]
					) || null
			} else {
				selectedItems.value = [...(selectedItems.value || []), option]
			}
		} else {
			selectedItems.value = [option]
		}

		isOptionsOpen.value = !props.closeOnSelect

		if (props.multiSelect) {
			const value = props.valueField
				? selectedItems.value?.map(item => item[props.valueField!])
				: selectedItems.value
			emit('update:modelValue', value)
		} else {
			const value = props.valueField
				? selectedItems.value?.[0]?.[props.valueField]
				: selectedItems.value?.[0]
			emit('update:modelValue', value || null)
		}
	}

	function isSelected(option: ComboboxItem) {
		if (props.valueField) {
			return selectedItems.value?.some((item) => item[props.valueField!] === option[props.valueField!])
		}
		return selectedItems.value?.some((item) => item[props.labelField] === option[props.labelField])
	}

	function getSelectedContent() {
		if (selectedItems.value && selectedItems.value.length > 0)
			if (props.multiSelect) {
				if (!props.maxSelectedDisplay) return selectedItems.value
				else if (
					selectedItems.value.length <=
					Number(props.maxSelectedDisplay)
				) {
					return selectedItems.value
				} else {
					const maxDisplay = selectedItems.value.slice(
						0,
						Number(props.maxSelectedDisplay)
					)
					maxDisplay.push({
						[props.labelField]:
							'+' +
							String(
								selectedItems.value.length -
								Number(props.maxSelectedDisplay)
							),
					})
					return maxDisplay
				}
			} else return selectedItems.value
		else return []
	}

	function toggleDropdown() {
		if (props.disabled) return
		isOptionsOpen.value = !isOptionsOpen.value
	}

	function closeDropdown() {
		isOptionsOpen.value = false
		searchtext.value = ''
	}

	// Watch searchtext changes and update provider filter
	watch(
		() => searchtext.value,
		(newText) => {
			if (!props.dataProvider?.filter) return
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField]: newText.trim().toLowerCase() },
				active: newText.trim().toLowerCase() != '',
			}
			props.dataProvider.setFilter(filter)
		}
	)

	const filteredOptions = computed(() => {
		return unref(props.dataProvider?.pageData) || []
	})

	function resolveSelectedFromValue() {
		if (!props.modelValue) {
			selectedItems.value = null
			return
		}

		if (!props.valueField) {
			selectedItems.value = Array.isArray(props.modelValue)
				? props.modelValue
				: [props.modelValue]
			return
		}

		const provider = props.dataProvider as any
		const data = unref(provider?.allData) || unref(provider?.pageData) || []
		if (data.length === 0) return // Wait for data to load

		const values = Array.isArray(props.modelValue) ? props.modelValue : [props.modelValue]
		const matchedItems = data.filter((item: any) => values.includes(item[props.valueField!]))

		if (matchedItems.length > 0) {
			selectedItems.value = matchedItems
		} else if (typeof props.modelValue === 'object') {
			// Fallback if modelValue is already an object but data hasn't matched yet
			selectedItems.value = Array.isArray(props.modelValue) ? props.modelValue : [props.modelValue]
		}
	}

	// Synchronously resolve initial selected value during setup for SSR compatibility
	resolveSelectedFromValue()

	onMounted(() => {
		// Initialize with empty filter to load all data
		if (props.searchbox && props.dataProvider?.filter) {
			props.dataProvider.setFilter(null)
		}
	})

	watch(
		() => props.modelValue,
		() => {
			resolveSelectedFromValue()
		}
	)

	// Watch for data loading to resolve initial values
	watch(
		() => unref((props.dataProvider as any)?.allData) || unref(props.dataProvider?.pageData),
		(newData) => {
			if (newData && newData.length > 0 && props.modelValue && (!selectedItems.value || selectedItems.value.length === 0 || !selectedItems.value[0][props.labelField])) {
				resolveSelectedFromValue()
			}
		}
	)

	return {
		selectedItems,
		isOptionsOpen,
		searchtext,
		selectItem,
		isSelected,
		getSelectedContent,
		toggleDropdown,
		closeDropdown,
		filteredOptions,
		loading: computed(() => unref(props.dataProvider?.loading) ?? false),
	}
}
