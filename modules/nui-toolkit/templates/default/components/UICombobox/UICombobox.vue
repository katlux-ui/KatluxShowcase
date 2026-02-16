<template lang="pug">
.UICombobox(v-click-outside="closeDropdown" :class="{ disabled: disabled, open: isOptionsOpen }")
	UIGrid(@click.stop="toggleDropdown"  align="center" justify="space-between").UICombobox__selected-content-container
		UIGrid(align="center" wrap="no-wrap").UICombobox__selected-content 
			.UICombobox__selected-content-item(
				v-if="getSelectedContent().length>0"
				v-for="(item, index) in getSelectedContent()"
				:key="item.value || item.id || index"
			) {{ item[labelField] }}
			.UICombobox__selected-content-placeholder(v-else) {{placeholder}}
		UIIcon(iconname="chevron" width="12" height="12").chevron
	UIDropdown(:isOpen="isOptionsOpen" fullWidth).UICombobox__options
		slot
			UIComboboxList(
				:searchbox="searchbox"
				v-model:searchtext="searchtextModel"
				:loading="loading"
				:filteredOptions="filteredOptions"
				:labelField="labelField"
				:selectItem="selectItem"
				:isSelected="isSelected"
			)
</template>

<script lang="ts" setup>
import UIComboboxList from './UIComboboxList.vue'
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
	&__selected-content-placeholder {
		color: var(--neutral-400);
	}
}
</style>
