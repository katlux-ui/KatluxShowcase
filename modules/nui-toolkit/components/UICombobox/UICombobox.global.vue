<script lang="ts" setup>
import { useUIComboboxLogic, UIComboboxDefaultProps, type UIComboboxProps, type UIComboboxEmits } from './UICombobox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIComboboxDefault from '@nui/toolkit/templates/default/components/UICombobox/UICombobox.vue'

const props = defineProps(UIComboboxDefaultProps)
const emit = defineEmits<UIComboboxEmits>()

// Use the logic composable
const {
	selectedItems,
	isOptionsOpen,
	searchtext,
	selectItem,
	isSelected,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	filteredOptions,
	loading
} = useUIComboboxLogic(props as UIComboboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UICombobox', UIComboboxDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	disabled: props.disabled,
	isOptionsOpen: isOptionsOpen.value,
	labelField: props.labelField,
	placeholder: props.placeholder,
	searchbox: props.searchbox,
	searchtext: searchtext.value,
	filteredOptions: filteredOptions.value,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	selectItem,
	isSelected,
	loading: loading.value
}))

function updateSearchText(val: string) {
	searchtext.value = val
}
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" @update:searchtext="updateSearchText")
</template>
