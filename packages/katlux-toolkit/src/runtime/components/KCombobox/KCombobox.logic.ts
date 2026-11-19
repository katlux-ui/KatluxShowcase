import type { ADataProvider } from '@katlux/providers'
import {
	EDataFilterOperator,
	type IDataFilter,
	type TDataRow,
} from '@katlux/providers'
import { ref, watch, computed, onMounted, unref, isRef, type PropType } from 'vue'
import { useDataProvider } from '../../composables/useDataProvider'
import { createLegacyEventEmitter } from '../../utils/deprecation'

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
	searchtext?: string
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
	maxHeight?: number
	scrollState?: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }
}

export interface KComboboxEmits {
	(e: 'update:modelValue', value: any): void
	(e: 'change', value: any): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'update:searchtext', value: string): void
	(e: 'update:scrollState', state: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }): void
	(e: 'scroll-state-change', state: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }): void
	(e: 'blur', event: FocusEvent): void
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
	searchtext: {
		type: String,
		default: '',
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
	},
	maxHeight: {
		type: Number,
		default: undefined
	}
}

export function useKComboboxLogic(props: KComboboxProps, emit: KComboboxEmits) {
	const emitWithLegacy = createLegacyEventEmitter('KCombobox', emit)
	const {
		pageData: dpPageData,
		loading: dpLoading,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		rowCount: dpRowCount,
		setCurrentPage: dpSetCurrentPage
	} = useDataProvider(() => props.dataProvider)

	const selectedItems = ref<ComboboxItem[] | null>(null)
	const isOptionsOpen = ref(false)
	const focusRequestId = ref(0)
	const highlightedIndex = ref<number>(-1)
	const searchtext = ref(props.searchtext || '')
	const loadedOptions = ref<ComboboxItem[]>([])
	const filteredOptions = computed(() => loadedOptions.value)
	const lastAppendedPage = ref(1)
	const hasMorePages = ref(true)

	watch(() => props.searchtext, (val) => {
		if (val !== undefined && val !== searchtext.value) {
			searchtext.value = val
		}
	})

	watch(searchtext, (val) => {
		emit('update:searchtext', val)
	})

	const virtualScrollState = computed(() => ({
		loadedCount: loadedOptions.value.length,
		hasMore: hasMorePages.value,
		lastAppendedPage: lastAppendedPage.value,
		totalCount: dpRowCount.value ?? 0
	}))

	watch(virtualScrollState, (state) => {
		emitWithLegacy('update:scrollState', ['scroll-state-change'], state)
	}, { deep: true })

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
		}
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

		if (props.closeOnSelect) {
			closeDropdown(true)
		} else {
			isOptionsOpen.value = true
		}

		if (props.multiSelect) {
			const value = props.valueField
				? selectedItems.value?.map(item => item[props.valueField!])
				: selectedItems.value
			emitWithLegacy('update:modelValue', ['change'], value)
		} else {
			const value = props.valueField
				? selectedItems.value?.[0]?.[props.valueField]
				: selectedItems.value?.[0]
			emitWithLegacy('update:modelValue', ['change'], value !== undefined ? value : null)
		}
	}

	function isSelected(option: ComboboxItem) {
		if (props.valueField) {
			return selectedItems.value?.some((item) => item[props.valueField!] === option[props.valueField!])
		}
		return selectedItems.value?.some((item) => item[props.labelField] === option[props.labelField])
	}

	function getSelectedContent() {
		if (selectedItems.value && selectedItems.value.length > 0) {
			const sanitizedItems = selectedItems.value.map(item => {
				if (item && item[props.labelField] && typeof item[props.labelField] === 'object' && item[props.labelField].__encrypted) {
					const val = props.valueField ? item[props.valueField] : item.id
					const decryptedCandidate = loadedOptions.value.find(opt => (props.valueField ? opt[props.valueField] : opt.id) === val)
						|| (unref((props.dataProvider as any)?.rowMap) || []).find((opt: any) => (props.valueField ? opt[props.valueField] : opt.id) === val)
						|| (dpPageData.value || []).find(opt => (props.valueField ? opt[props.valueField] : opt.id) === val)
					if (decryptedCandidate && (typeof decryptedCandidate[props.labelField] === 'string' || !decryptedCandidate[props.labelField]?.__encrypted)) {
						return decryptedCandidate
					}
				}
				return item
			})

			if (props.multiSelect) {
				if (!props.maxSelectedDisplay) return sanitizedItems
				else if (
					sanitizedItems.length <=
					Number(props.maxSelectedDisplay)
				) {
					return sanitizedItems
				} else {
					const maxDisplay = sanitizedItems.slice(
						0,
						Number(props.maxSelectedDisplay)
					)
					maxDisplay.push({
						[props.labelField]:
							'+' +
							String(
								sanitizedItems.length -
								Number(props.maxSelectedDisplay)
							),
					})
					return maxDisplay
				}
			} else return sanitizedItems
		} else return []
	}

	function toggleDropdown() {
		if (props.disabled) return
		isOptionsOpen.value = !isOptionsOpen.value
	}

	function closeDropdown(restoreFocus = false) {
		isOptionsOpen.value = false
		searchtext.value = ''
		highlightedIndex.value = -1
		if (restoreFocus) {
			focusRequestId.value += 1
		}
	}

	function setHighlightedIndex(index: number) {
		highlightedIndex.value = index
	}

	function onKeyDown(e: KeyboardEvent, fromSearchInput = false) {
		if (props.disabled) return

		const total = filteredOptions.value.length

		switch (e.key) {
			case 'ArrowDown': {
				e.preventDefault()
				if (!isOptionsOpen.value) {
					isOptionsOpen.value = true
					const selectedIdx = filteredOptions.value.findIndex(opt => isSelected(opt))
					highlightedIndex.value = selectedIdx >= 0 ? selectedIdx : 0
				} else if (total > 0) {
					highlightedIndex.value = highlightedIndex.value < total - 1 ? highlightedIndex.value + 1 : 0
				}
				break
			}
			case 'ArrowUp': {
				e.preventDefault()
				if (!isOptionsOpen.value) {
					isOptionsOpen.value = true
					highlightedIndex.value = total > 0 ? total - 1 : 0
				} else if (total > 0) {
					highlightedIndex.value = highlightedIndex.value > 0 ? highlightedIndex.value - 1 : total - 1
				}
				break
			}
			case 'Home': {
				if (isOptionsOpen.value && total > 0) {
					e.preventDefault()
					highlightedIndex.value = 0
				}
				break
			}
			case 'End': {
				if (isOptionsOpen.value && total > 0) {
					e.preventDefault()
					highlightedIndex.value = total - 1
				}
				break
			}
			case 'Enter': {
				if (isOptionsOpen.value) {
					e.preventDefault()
					if (highlightedIndex.value >= 0 && highlightedIndex.value < total) {
						selectItem(filteredOptions.value[highlightedIndex.value])
					}
				} else {
					e.preventDefault()
					isOptionsOpen.value = true
				}
				break
			}
			case ' ':
			case 'Space': {
				if (!fromSearchInput) {
					e.preventDefault()
					if (isOptionsOpen.value) {
						if (highlightedIndex.value >= 0 && highlightedIndex.value < total) {
							selectItem(filteredOptions.value[highlightedIndex.value])
						}
					} else {
						isOptionsOpen.value = true
					}
				}
				break
			}
			case 'Escape': {
				if (isOptionsOpen.value) {
					e.preventDefault()
					closeDropdown(true)
				}
				break
			}
			case 'Tab': {
				if (isOptionsOpen.value) {
					closeDropdown(false)
				}
				break
			}
			default: {
				if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
					if (props.searchbox) {
						if (!isOptionsOpen.value) {
							isOptionsOpen.value = true
						}
						if (!fromSearchInput) {
							e.preventDefault()
							searchtext.value = e.key
						}
					} else {
						const char = e.key.toLowerCase()
						const matchIdx = filteredOptions.value.findIndex(opt => {
							const label = String(opt[props.labelField] || '').toLowerCase()
							return label.startsWith(char)
						})
						if (matchIdx >= 0) {
							highlightedIndex.value = matchIdx
							if (!isOptionsOpen.value) {
								isOptionsOpen.value = true
							}
						}
					}
				}
				break
			}
		}
	}

	watch(isOptionsOpen, (open) => {
		emit('update:isOptionsOpen', open)
		if (!open) {
			highlightedIndex.value = -1
		} else if (filteredOptions.value.length > 0 && highlightedIndex.value === -1) {
			const selectedIdx = filteredOptions.value.findIndex(opt => isSelected(opt))
			highlightedIndex.value = selectedIdx >= 0 ? selectedIdx : 0
		}
	})

	watch(() => filteredOptions.value.length, (newLen) => {
		if (highlightedIndex.value >= newLen) {
			highlightedIndex.value = newLen - 1
		}
	})

	// Watch searchtext changes and update provider filter without overwriting other field filters
	watch(
		() => searchtext.value,
		(newText) => {
			if (!props.dataProvider) return
			const trimmed = newText.trim().toLowerCase()
			const rawCurrentFilter: IDataFilter | null = (
				isRef(props.dataProvider.filter)
					? props.dataProvider.filter.value
					: (props.dataProvider.filter ?? null)
			) as IDataFilter | null

			let nextFilter: IDataFilter | null = null

			// Helper to check if a filter was created by this combobox search
			const isComboboxFilter = (f: any): boolean => {
				if (!f || typeof f !== 'object') return false
				if (f.__source === 'kcombobox') return true
				if (f.field && typeof f.field === 'object' && !Array.isArray(f.field) && props.labelField in f.field) {
					return true
				}
				return false
			}

			if (rawCurrentFilter && typeof rawCurrentFilter === 'object') {
				const currentFilterCopy: IDataFilter = JSON.parse(JSON.stringify(rawCurrentFilter))

				if (currentFilterCopy.field && typeof currentFilterCopy.field === 'object' && !Array.isArray(currentFilterCopy.field)) {
					// Field is an object map of field-value criteria (e.g. { role: 'admin' })
					const currentFields = currentFilterCopy.field as Record<string, any>
					const updatedFields: Record<string, any> = { ...currentFields }
					if (trimmed !== '') {
						updatedFields[props.labelField] = trimmed
						nextFilter = {
							...currentFilterCopy,
							operator: currentFilterCopy.operator || EDataFilterOperator.In,
							field: updatedFields,
							active: true
						}
					} else {
						delete updatedFields[props.labelField]
						const hasRemaining = Object.keys(updatedFields).length > 0
						nextFilter = hasRemaining
							? {
								...currentFilterCopy,
								field: updatedFields,
								active: currentFilterCopy.active,
								operator: currentFilterCopy.operator || EDataFilterOperator.In
							}
							: null
					}
				} else if (Array.isArray(currentFilterCopy.field)) {
					// Compound filters array (e.g. [filterA, filterB])
					const otherSubFilters = (currentFilterCopy.field as any[]).filter(f => !isComboboxFilter(f))
					if (trimmed !== '') {
						const comboSub: IDataFilter = {
							operator: EDataFilterOperator.In,
							field: { [props.labelField]: trimmed },
							active: true,
							__source: 'kcombobox'
						} as any
						nextFilter = {
							...currentFilterCopy,
							field: [...otherSubFilters, comboSub],
							active: true,
							operator: currentFilterCopy.operator || EDataFilterOperator.In
						}
					} else {
						if (otherSubFilters.length === 0) {
							nextFilter = null
						} else if (otherSubFilters.length === 1) {
							nextFilter = otherSubFilters[0]
						} else {
							nextFilter = {
								...currentFilterCopy,
								field: otherSubFilters,
								active: currentFilterCopy.active,
								operator: currentFilterCopy.operator || EDataFilterOperator.In
							}
						}
					}
				}
			} else if (trimmed !== '') {
				nextFilter = {
					operator: EDataFilterOperator.In,
					field: { [props.labelField]: trimmed },
					active: true
				}
			}

			if (typeof props.dataProvider.setFilter === 'function') {
				props.dataProvider.setFilter(nextFilter)
			} else if (isRef(props.dataProvider.filter)) {
				props.dataProvider.filter.value = nextFilter
			} else {
				props.dataProvider.filter = nextFilter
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

	function resolveSelectedFromValue() {
		if (props.modelValue === undefined || props.modelValue === null || props.modelValue === '') {
			selectedItems.value = null
			return
		}

		if (!props.valueField) {
			selectedItems.value = Array.isArray(props.modelValue)
				? props.modelValue
				: [props.modelValue]
			return
		}

		const values = Array.isArray(props.modelValue) ? props.modelValue : [props.modelValue]

		// If current selectedItems already matches modelValue and has decrypted labelField, retain it
		if (selectedItems.value && selectedItems.value.length === values.length) {
			const currentMatches = values.every(v =>
				selectedItems.value!.some(item => {
					const itemVal = item[props.valueField!]
					const labelVal = item[props.labelField]
					const isDecrypted = typeof labelVal === 'string' || (labelVal && typeof labelVal === 'object' && !labelVal.__encrypted)
					return itemVal === v && Boolean(isDecrypted)
				})
			)
			if (currentMatches) {
				return
			}
		}

		const provider = props.dataProvider as any
		const rowMap = unref(provider?.rowMap)
		const pageData = dpPageData.value || unref(provider?.pageData)
		const data = (Array.isArray(loadedOptions.value) && loadedOptions.value.length > 0)
			? loadedOptions.value
			: (Array.isArray(rowMap) && rowMap.length > 0)
				? rowMap
				: (Array.isArray(pageData) && pageData.length > 0)
					? pageData
					: unref(provider?.allData) || []
		if (data.length === 0) return // Wait for data to load

		const matchedItems = data.filter((item: any) => values.includes(item[props.valueField!]))

		if (matchedItems.length > 0) {
			selectedItems.value = matchedItems
		} else if (typeof props.modelValue === 'object') {
			// Fallback if modelValue is already an object but data hasn't matched yet
			selectedItems.value = Array.isArray(props.modelValue) ? props.modelValue : [props.modelValue]
		} else {
			selectedItems.value = null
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
			if (props.modelValue !== undefined && props.modelValue !== null && (!selectedItems.value || selectedItems.value.length === 0 || !selectedItems.value[0]?.[props.labelField] || selectedItems.value[0]?.[props.labelField]?.__encrypted)) {
				resolveSelectedFromValue()
			}
		}
	)

	watch(
		() => props.dataProvider,
		() => {
			loadedOptions.value = []
			lastAppendedPage.value = 1
			hasMorePages.value = true
			syncLoadedOptions()
			resolveSelectedFromValue()
		}
	)

	return {
		selectedItems,
		isOptionsOpen,
		focusRequestId,
		highlightedIndex,
		onKeyDown,
		setHighlightedIndex,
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
		virtualScrollState,
	}
}
