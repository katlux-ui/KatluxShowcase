import type { ADataProvider } from '@katlux/providers'
import {
	EDataFilterOperator,
	type IDataFilter,
	type TDataRow,
} from '@katlux/providers'
import { ref, watch, computed, onMounted, type PropType } from 'vue'

export type ComboboxItem = TDataRow

export interface KComboboxProps {
	dataProvider: ADataProvider
	closeOnSelect?: boolean
	disabled?: boolean
	multiSelect?: boolean
	maxSelectedDisplay?: number | string | false
	placeholder?: string
	searchbox?: boolean
	visibleFields?: Array<String> | null
	labelField: string
	modelValue?: ComboboxItem | ComboboxItem[] | null
	teleportTo?: string
}

export interface KComboboxEmits {
	(e: 'update:modelValue', value: ComboboxItem | ComboboxItem[] | null): void
}

export const KComboboxDefaultProps = {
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
	visibleFields: {
		type: Array as PropType<Array<String>>,
		default: null,
	},
	labelField: {
		type: String,
		required: true,
	},
	modelValue: {
		type: [Object, Array] as PropType<ComboboxItem | ComboboxItem[] | null>,
		default: null,
	},
	teleportTo: {
		type: String as PropType<string>,
		default: undefined,
	},
}

export function useKComboboxLogic(props: KComboboxProps, emit: KComboboxEmits) {
	const selectedItems = ref<ComboboxItem[] | null>(null)
	const isOptionsOpen = ref(false)
	const searchtext = ref('')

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
			emit('update:modelValue', selectedItems.value)
		} else {
			emit('update:modelValue', selectedItems.value?.[0] || null)
		}
	}

	function isSelected(option: ComboboxItem) {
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
			props.dataProvider.filter.value = filter
		}
	)

	const filteredOptions = computed(() => {
		return props.dataProvider?.pageData.value || []
	})

	onMounted(() => {
		selectedItems.value = Array.isArray(props.modelValue)
			? props.modelValue
			: props.modelValue
				? [props.modelValue]
				: null

		// Initialize with empty filter to load all data
		if (props.searchbox && props.dataProvider?.filter) {
			props.dataProvider.filter.value = null
		}
	})

	watch(
		() => props.modelValue,
		(newSelected) => {
			selectedItems.value = Array.isArray(newSelected)
				? newSelected
				: newSelected
					? [newSelected]
					: null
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
		loading: computed(() => props.dataProvider?.loading.value ?? false),
	}
}
