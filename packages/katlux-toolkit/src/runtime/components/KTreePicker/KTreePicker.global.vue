<script setup lang="ts">
import { KTreePickerDefaultProps, type KTreePickerProps, useKTreePickerLogic } from './KTreePicker.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { ref, computed, watch } from 'vue'
import KTreePickerDefault from '../../presets/default/components/KTreePicker/KTreePicker.vue'
import { createLegacyEventEmitter } from '../../utils/deprecation'

const props = defineProps(KTreePickerDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: any): void
	(e: 'change', value: any): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'update:searchtext', value: string): void
	(e: 'update:expandedNodes', value: any): void
	(e: 'node-toggle', nodeId: string | number): void
	(e: 'update:scrollState', value: any): void
	(e: 'scroll-state-change', value: any): void
}>()

const emitWithLegacy = createLegacyEventEmitter('KTreePicker', emit)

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
	loading,
	initialLoading
} = useKTreePickerLogic(props as KTreePickerProps, emit)

watch(isOptionsOpen, (newVal) => {
	emit('update:isOptionsOpen', newVal)
})

const presetRef = ref<any>(null)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTreePicker', KTreePickerDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	// KTreePicker specific
	modelValue: props.modelValue,
	dataProvider: props.dataProvider,
	idKey: props.idKey,
	parentKey: props.parentKey,
	iconField: props.iconField,
	
	// KCombobox required props (from logic)
	disabled: props.disabled,
	isOptionsOpen: isOptionsOpen.value,
	labelField: props.labelField,
	placeholder: props.placeholder,
	searchbox: props.searchbox, 
	searchPlaceholder: props.searchPlaceholder,
	searchtext: searchtext.value,
	multiSelect: props.multiSelect,
	filteredOptions: filteredOptions.value,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	selectItem,
	isSelected,
	loading: Boolean(loading.value || initialLoading?.value || props.loading),
	closeOnSelect: props.closeOnSelect,
	valueField: props.valueField || props.idKey,
	validation: props.validation,
	validationText: props.validationText,
	fullWidth: props.fullWidth,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
}))

function onUpdateModelValue(val: any) {
	emitWithLegacy('update:modelValue', ['change'], val)
}

function updateSearchText(val: string) {
	searchtext.value = val
	emit('update:searchtext', val)
}

function updateIsOptionsOpen(val: boolean) {
	isOptionsOpen.value = val
}

function onNodeToggle(nodeId: string | number) {
	emit('node-toggle', nodeId)
}

function onUpdateExpandedNodes(val: any) {
	emit('update:expandedNodes', val)
}

defineExpose({
	selectedItems,
	isOptionsOpen,
	searchtext,
	selectItem,
	isSelected,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	recalculateHeight: () => presetRef.value?.recalculateHeight?.(),
	calculatedHeight: computed(() => presetRef.value?.calculatedHeight)
})
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	ref="presetRef"
	v-bind="templateProps"
	@update:modelValue="onUpdateModelValue"
	@update:searchtext="updateSearchText"
	@update:isOptionsOpen="updateIsOptionsOpen"
	@node-toggle="onNodeToggle"
	@update:expandedNodes="onUpdateExpandedNodes"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
