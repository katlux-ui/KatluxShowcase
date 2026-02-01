<template lang="pug">
.UICombobox(v-click-outside="closeDropdown" :class="{ disabled: disabled, open: isOptionsOpen }")
	UIGrid(@click.stop="toggleDropdown"  align="center" justify="space-between").UICombobox__selected-content-container
		UIGrid(align="center" wrap="no-wrap").UICombobox__selected-content 
			.UICombobox__selected-content-item(
				v-if="getSelectedContent().length>0"
				v-for="item in getSelectedContent()"
				:key="item.value"
			) {{ item[labelField] }}
			.UICombobox__selected-content-placeholder(v-else) {{placeholder}}
		UIIcon(iconname="chevron" width="12" height="12").chevron
	UIDropdown(:isOpen="isOptionsOpen" fullWidth).UICombobox__options
		.UICombobox__options-content
			UITextbox(v-if="searchbox" v-model="searchtextModel" placeholder="Search..." showClear)
			.UICombobox__loading(v-if="loading")
				.UICombobox__loading-spinner
			ul.UICombobox__options-list(v-else)
				li.UICombobox__options-list-item(
					v-for="option in filteredOptions"
					:key="option.value"
					@click.stop="selectItem(option)"
				)
					UIGrid(align="center" justify="space-between" wrap="nowrap")
						span {{ option[labelField] }}
						UIIcon(iconname="check" width="12" height="12" :class="{'visible': isSelected(option)}")
</template>

<script lang="ts" setup>
import type { ComboboxItem } from '../../../../components/UICombobox/UICombobox.logic'

const props = defineProps<{
	disabled: boolean
	isOptionsOpen: boolean
	labelField: string
	placeholder: string
	searchbox: boolean
	searchtext: string
	filteredOptions: any[]
	getSelectedContent: () => any[]
	toggleDropdown: () => void
	closeDropdown: () => void
	selectItem: (option: ComboboxItem) => void
	isSelected: (option: ComboboxItem) => boolean
	loading: boolean
}>()

const emit = defineEmits<{
	(e: 'update:searchtext', value: string): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})
</script>

<style lang="scss" scoped>
.UICombobox {
	box-sizing: border-box;
	width: 200px;
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	padding: 0px var(--component-gap);

	background-color: var(--neutral-50);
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
		gap: var(--component-gap);
		&-item {
			padding: calc(var(--component-gap) / 2);
			border: var(--input-border);
			border-radius: var(--input-border-radius);
			background-color: var(--input-button-bg);
			&:hover {
				background-color: var(--input-button-hover-bg);
			}
		}
	}

	&__options {
		width: 100%;
		&-content {
			margin: -var(--grid-gap);
		}
		&-list {
			max-height: 500px;
			overflow-y: auto;
			&-item {
				cursor: pointer;
				height: 40px;
				padding: 10px;
				box-sizing: border-box;

				border-bottom: 1px solid var(--border-color-light);
				&:hover {
					background-color: var(--background-color-medium);
				}
				&:last-child {
					border-bottom: none;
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

	&__loading {
		padding: 10px;
		display: flex;
		justify-content: center;
		align-items: center;

		&-spinner {
			width: 20px;
			height: 20px;
			border: 2px solid var(--border-color-light);
			border-top-color: var(--primary-color-500);
			border-radius: 50%;
			animation: spin 0.8s linear infinite;
		}

		@keyframes spin {
			to {
				transform: rotate(360deg);
			}
		}
	}
}
</style>
