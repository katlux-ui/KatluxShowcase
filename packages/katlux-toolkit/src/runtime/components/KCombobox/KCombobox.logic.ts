import type { ADataProvider } from '@katlux/providers'
import {
	EDataFilterOperator,
	type IDataFilter,
	type TDataRow,
} from '@katlux/providers'
import { ref, watch, computed, onMounted, unref, type PropType } from 'vue'
import { useDataProvider } from '../../composables/useDataProvider'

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
	virtualScroll?: boolean
	itemHeight?: number
	buffer?: number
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
	},
	virtualScroll: {
		type: Boolean,
		default: true
	},
	itemHeight: {
		type: Number,
		default: 40
	},
	buffer: {
		type: Number,
		default: 5
	}
}

export function useKComboboxLogic(props: KComboboxProps, emit: KComboboxEmits) {
	const {
		pageData: dpPageData,
		loading: dpLoading,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		rowCount: dpRowCount,
		setCurrentPage: dpSetCurrentPage
	} = useDataProvider(props.dataProvider)

	const selectedItems = ref<ComboboxItem[] | null>(null)
	const isOptionsOpen = ref(false)
	const searchtext = ref('')
	const loadedOptions = ref<ComboboxItem[]>([])
	const lastAppendedPage = ref(1)
	const hasMorePages = ref(true)

	function getItemKey(item: ComboboxItem, index?: number): any {
		if (!item) return index
		if (props.valueField && item[props.valueField] !== undefined) return item[props.valueField]
		const idKey = (props.dataProvider as any)?.idKey || 'id'
		if (item[idKey] !== undefined) return item[idKey]
		if (props.labelField && item[props.labelField] !== undefined) return item[props.labelField]
		return index
	}

	function syncLoadedOptions() {
		const currentData = dpPageData.value || []
		const currentPageNum = dpCurrentPage.value ?? 1
		const currentSize = dpPageSize.value ?? 10

		if (currentSize <= 0) {
			loadedOptions.value = [...currentData]
			hasMorePages.value = false
			return
		}

		if (currentPageNum === 1) {
			loadedOptions.value = [...currentData]
			lastAppendedPage.value = 1
			hasMorePages.value = currentData.length >= currentSize
		} else {
			const existingKeys = new Set(loadedOptions.value.map((item, idx) => getItemKey(item, idx)))
			const newItems = currentData.filter((item, idx) => !existingKeys.has(getItemKey(item, idx)))
			if (newItems.length > 0) {
				loadedOptions.value = [...loadedOptions.value, ...newItems]
				lastAppendedPage.value = currentPageNum
			}
			hasMorePages.value = currentData.length >= currentSize
		}
	}

	// Initialize immediately with current data
	syncLoadedOptions()

	watch(
		() => dpPageData.value,
		() => {
			syncLoadedOptions()
		},
		{ deep: true }
	)

	watch(
		() => dpCurrentPage.value,
		(newPage) => {
			if (newPage === 1) {
				syncLoadedOptions()
			}
		}
	)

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
			if (!props.dataProvider) return
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField]: newText.trim().toLowerCase() },
				active: newText.trim().toLowerCase() !== '',
			}
			if (typeof props.dataProvider.setFilter === 'function') {
				props.dataProvider.setFilter(filter)
			} else if (props.dataProvider.filter && typeof props.dataProvider.filter === 'object' && 'value' in props.dataProvider.filter) {
				props.dataProvider.filter.value = filter
			} else {
				props.dataProvider.filter = filter
			}
		}
	)

	const canLoadMore = computed(() => {
		if (dpLoading.value) return false
		const currentSize = dpPageSize.value ?? 10
		if (currentSize <= 0) return false

		const totalCount = dpRowCount.value ?? 0
		if (totalCount > 0) {
			return loadedOptions.value.length < totalCount
		}

		return hasMorePages.value && (dpPageData.value?.length || 0) >= currentSize
	})

	const loadingMore = computed(() => {
		return dpLoading.value && loadedOptions.value.length > 0
	})

	const initialLoading = computed(() => {
		return dpLoading.value && loadedOptions.value.length === 0
	})

	function loadMore() {
		if (!canLoadMore.value || dpLoading.value) return
		const nextPage = (dpCurrentPage.value ?? 1) + 1
		if (typeof dpSetCurrentPage === 'function') {
			dpSetCurrentPage(nextPage)
		}
	}

	const filteredOptions = computed(() => {
		return loadedOptions.value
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
		const data = unref(provider?.allData) || loadedOptions.value || dpPageData.value || []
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

	watch(
		() => props.modelValue,
		() => {
			resolveSelectedFromValue()
		}
	)

	// Watch for data loading to resolve initial values
	watch(
		() => [unref((props.dataProvider as any)?.allData), unref(props.dataProvider?.pageData), loadedOptions.value.length],
		() => {
			if (props.modelValue && (!selectedItems.value || selectedItems.value.length === 0 || !selectedItems.value[0]?.[props.labelField])) {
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
		loading: dpLoading,
		loadingMore,
		initialLoading,
		canLoadMore,
		loadMore,
		virtualScroll: props.virtualScroll ?? true,
		itemHeight: props.itemHeight ?? 40,
		buffer: props.buffer ?? 5,
	}
}
