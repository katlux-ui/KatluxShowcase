<template lang="pug">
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
	searchbox: boolean
	searchtext: string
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
.UICombobox__options {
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

.UICombobox__loading {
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
