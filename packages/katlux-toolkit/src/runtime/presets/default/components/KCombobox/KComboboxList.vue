<template lang="pug">
.KCombobox__options-content
	KTextbox(v-if="searchbox" v-model="searchtextModel" :placeholder="searchPlaceholder" :showClear="true")
	.KCombobox__loading(v-if="loading")
		.KCombobox__loading-spinner
	ul.KCombobox__options-list(v-else)
		li.KCombobox__options-list-item(
			v-for="option in filteredOptions"
			:key="option.value"
			@click.stop="selectItem(option)"
		)
			KGrid(align="center" justify="space-between" wrap="nowrap")
				span.KCombobox__options-list-item__text {{ option[labelField] }}
				KIcon(iconname="check" width="12" height="12" :class="{'visible': isSelected(option)}")
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { ComboboxItem } from '../../../../components/KCombobox/KCombobox.logic'

const props = defineProps<{
	searchbox: boolean
	searchtext: string
	searchPlaceholder: string
	loading: boolean
	filteredOptions: any[]
	labelField: string
	selectItem: (option: ComboboxItem) => void
	isSelected: (option: ComboboxItem) => boolean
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
.KCombobox__options {
	&-content {
		margin: -var(--grid-gap);
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1;
		overflow: hidden;
	}
	&-list {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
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
			&__text {
				text-overflow: ellipsis;
				overflow: hidden;
				white-space: nowrap;	
			}
		}

		.KIcon {
			visibility: hidden;
			&.visible {
				visibility: visible;
				width: 12px;
			}
		}
	}
}

.KCombobox__loading {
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
</style>
