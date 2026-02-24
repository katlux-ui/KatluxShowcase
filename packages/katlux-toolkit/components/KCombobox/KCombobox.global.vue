<script lang="ts" setup>
import { useUIComboboxLogic, KComboboxDefaultProps, type KComboboxProps, type KComboboxEmits } from './KCombobox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KComboboxDefault from '@katlux/toolkit/templates/default/components/KCombobox/KCombobox.vue'

const props = defineProps(KComboboxDefaultProps)
const emit = defineEmits<KComboboxEmits>()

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
} = useUIComboboxLogic(props as KComboboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KCombobox', KComboboxDefault)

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
