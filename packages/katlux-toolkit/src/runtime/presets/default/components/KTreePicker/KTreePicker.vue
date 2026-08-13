<template lang="pug">
KCombobox(
	:label="label"
	:dataProvider="dataProvider"
	:disabled="disabled"
	v-model:isOptionsOpen="isOptionsOpenModel"
	:labelField="labelField"
	:placeholder="placeholder"
	:searchbox="searchbox"
	:searchtext="searchtext"
	:filteredOptions="filteredOptions"
	:getSelectedContent="getSelectedContent"
	:toggleDropdown="toggleDropdown"
	:closeDropdown="closeDropdown"
	:selectItem="selectItem"
	:isSelected="isSelected"
	:loading="loading"
	:fullWidth="fullWidth"
	:validation="validation"
	:validationText="validationText"
)
	.KTreePicker__tree-container
		.KTreePicker__search(v-if="searchbox")
			KTextbox(
				v-model="searchtextModel"
				:placeholder="searchPlaceholder"
				showClear
			)
		KTree(
			:dataProvider="dataProvider"
			:idKey="idKey"
			:parentKey="parentKey"
			:labelField="labelField"
			:iconField="iconField"
			:loading="loading"
			:multiSelect="multiSelect"
			:isNodeSelected="isSelected"
			:searchtext="searchtext"
			:selectable="true"
			@select="onTreeSelect"
		)
</template>

<script lang="ts" setup>
import { computed } from 'vue'
// Props passed from global component (which handles the logic)
const props = defineProps<{
	label?: string
	// Tree specific
	dataProvider: any 
	idKey?: string
	parentKey?: string
	iconField?: string
	
	// Combobox Logic Props
	disabled: boolean
	isOptionsOpen: boolean
	labelField: string
	placeholder: string
	searchbox: boolean
	searchPlaceholder: string
	multiSelect: boolean
	searchtext: string
	filteredOptions: any[]
	getSelectedContent: () => any[]
	toggleDropdown: () => void
	closeDropdown: () => void
	selectItem: (option: any) => void
	isSelected: (option: any) => boolean
	loading: boolean
	closeOnSelect: boolean
	fullWidth: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:searchtext', value: string): void
	(e: 'update:isOptionsOpen', value: boolean): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

const isOptionsOpenModel = computed({
	get: () => props.isOptionsOpen,
	set: (value) => emit('update:isOptionsOpen', value)
})

function onTreeSelect(node: any) {
	// Call the selectItem method from logic
	props.selectItem(node)
	
	// If closeOnSelect is true, we should close the dropdown
	// but selectItem might have already toggled it if it was a distinct action?
	// In KCombobox.logic.ts: selectItem sets isOptionsOpen = !closeOnSelect
	// So it should be handled there!
	
	// However, selectItem expects a ComboboxItem (TDataRow).
	// KTree returns a node object which should be compatible.
}
</script>

<style lang="scss" scoped>
.KTreePicker__tree-container {
	padding: 10px;
	margin: -var(--grid-gap);
	display: flex;
	flex-direction: column;
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	min-width: 250px;
	background-color: var(--panel-bg-default);
	color: var(--font-color-primary);
}


</style>
