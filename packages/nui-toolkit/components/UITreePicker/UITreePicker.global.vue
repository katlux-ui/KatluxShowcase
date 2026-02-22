<script setup lang="ts">
import { UITreePickerDefaultProps, type UITreePickerProps, useUITreePickerLogic } from './UITreePicker.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UITreePickerDefault from '../../templates/default/components/UITreePicker/UITreePicker.vue'

const props = defineProps(UITreePickerDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: any): void
	(e: 'change', value: any): void
}>()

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
} = useUITreePickerLogic(props as UITreePickerProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UITreePicker', UITreePickerDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	// UITreePicker specific
	modelValue: props.modelValue,
	dataProvider: props.dataProvider,
	idKey: props.idKey,
	parentKey: props.parentKey,
	iconField: props.iconField,
	
	// UICombobox required props (from logic)
	disabled: props.disabled,
	isOptionsOpen: isOptionsOpen.value,
	labelField: props.labelField,
	placeholder: props.placeholder,
	searchbox: props.searchbox, 
	searchtext: searchtext.value,
	multiSelect: props.multiSelect,
	filteredOptions: filteredOptions.value,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	selectItem,
	isSelected,
	loading: loading.value || props.loading,
	closeOnSelect: props.closeOnSelect
}))

function onUpdateModelValue(val: any) {
	emit('update:modelValue', val)
}

function onChange(val: any) {
	emit('change', val)
}

function updateSearchText(val: string) {
	searchtext.value = val
}
</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
	@update:modelValue="onUpdateModelValue"
	@change="onChange"
	@update:searchtext="updateSearchText"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
