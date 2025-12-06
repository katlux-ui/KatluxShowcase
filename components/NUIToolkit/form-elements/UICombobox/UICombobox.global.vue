<template lang="pug">
.UICombobox(v-click-outside="closeDropdown" :class="{ disabled: props.disabled, open: isOptionsOpen }")
	UIGrid(@click.stop="toggleDropdown"  align="center" justify="space-between").UICombobox__selected-content-container
		UIGrid(align="center" wrap="no-wrap").UICombobox__selected-content 
			.UICombobox__selected-content-item(
				v-if="getSelectedContent().length>0"
				v-for="item in getSelectedContent()"
				:key="item.value"
			) {{ item[props.labelField] }}
			.UICombobox__selected-content-placeholder(v-else) {{props.placeholder}}
		UIIcon(iconname="chevron" width="12" height="12").chevron
	UIDropdown(:isOpen="isOptionsOpen" fullWidth).UICombobox__options
		.UICombobox__options-content
			UITextbox(v-if="searchbox" v-model="searchtext" placeholder="Search..." showClear)
			ul.UICombobox__options-list
				li.UICombobox__options-list-item(
					v-for="option in filteredOptions"
					:key="option.value"
					@click.stop="selectItem(option)"
				)
					UIGrid(align="center" justify="space-between" wrap="nowrap")
						span {{ option[props.labelField] }}
						UIIcon(iconname="check" width="12" height="12" /*v-if="isSelected(option)"*/ :class="{'visible': isSelected(option)}")
				
</template>
<script lang="ts" setup>
	import type { ADataProvider } from '../../services/DataProvider/ADataProvider'
	import {
		EDataFilterOperator,
		type IDataFilter,
		type TDataRow,
	} from '../../services/DataProvider/types'

	type ComboboxItem = TDataRow

	const props = defineProps<{
		dataProvider: ADataProvider
		closeOnSelect?: boolean | false
		disabled?: boolean
		multiSelect?: boolean
		maxSelectedDisplay?: number | string | false
		placeholder?: string | 'select'
		searchbox?: boolean | false
		visibleFields?: Array<String> | null
		labelField: string
	}>()

	// Emit an event to update the selected item and close the dropdown
	const emit = defineEmits<{
		(e: 'update:selected', value: ComboboxItem): void
	}>()
	const selected = defineModel<ComboboxItem | ComboboxItem[] | null>()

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
			selected.value = selectedItems.value
		} else selected.value = selectedItems.value?.[0]
	}
	// Watch searchtext changes and update provider filter
	watch(
		() => searchtext.value,
		(newText) => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField]: newText.trim().toLowerCase() },
				active: newText.trim().toLowerCase() != '',
			}
			props.dataProvider.filter.value = filter
		}
	)

	const filteredOptions = computed(() => {
		return props.dataProvider.pageData.value
	})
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

	onMounted(() => {
		selectedItems.value = Array.isArray(selected.value)
			? selected.value
			: selected.value
			? [selected.value]
			: null

		// Initialize with empty filter to load all data
		if (props.searchbox) {
			props.dataProvider.filter.value = null
		}
	})

	watch(
		() => selected.value,
		(newSelected) => {
			selectedItems.value = Array.isArray(newSelected)
				? newSelected
				: newSelected
				? [newSelected]
				: null
		}
	)
</script>
<style lang="scss">
	.UICombobox {
		box-sizing: border-box;
		width: 200px;
		border: $input-border;
		border-radius: $input-border-radius;
		//overflow: hidden;
		padding: 0px $component-gap;

		background-color: $neutral-50;
		height: 40px;
		position: relative;
		&__selected-content-container {
			cursor: pointer;

			box-sizing: border-box;
			height: 100%;
		}
		.chevron {
			transform: rotate(90deg);
			transition: transform 0.3s ease-in-out;
		}
		&.open {
			.chevron {
				transform: rotate(270deg);
			}
		}
		&.disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}
		&__selected-content {
			height: 100%;
			max-width: calc(100% - 40px);
			text-overflow: ellipsis;
			overflow: hidden;
			white-space: nowrap;
			gap: $component-gap;
			&-item {
				padding: calc($component-gap / 2);
				border: $input-border;
				border-radius: $input-border-radius;
				background-color: $input-button-bg;
				$color: $input-button-font-color;
				&:hover {
					background-color: $input-button-hover-bg;
				}
			}
		}

		&__options {
			width: 100%;
			&-content {
				margin: -$grid-gap;
			}
			&-list {
				max-height: 500px;
				overflow-y: auto;
				&-item {
					cursor: pointer;
					height: 40px;
					padding: 10px;
					box-sizing: border-box;

					border-bottom: 1px solid $border-color-light;
					&:hover {
						background-color: $background-color-medium;
					}
				}

				.UIIcon {
					visibility: hidden;
					&.visible {
						visibility: visible;
						width: 12px;
					}
				}
			}
		}
	}
</style>
