<template lang="pug">
UICombobox(
	:disabled="disabled"
	:isOptionsOpen="isOptionsOpen"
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
)
	template(#default)
		.UITreePicker__tree-container
			.UITreePicker__search(v-if="searchbox" style="margin-bottom: 10px")
				UITextbox(
					v-model="searchtextModel"
					placeholder="Search..."
					showClear
				)
			UITree(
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
import UICombobox from '../UICombobox/UICombobox.vue'
import UITree from '@nui/toolkit/components/UITree/UITree.global.vue'
import UITextbox from '@nui/toolkit/components/UITextbox/UITextbox.global.vue'
// Props passed from global component (which handles the logic)
const props = defineProps<{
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
}>()

const emit = defineEmits<{
	(e: 'update:searchtext', value: string): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

function onTreeSelect(node: any) {
	// Call the selectItem method from logic
	props.selectItem(node)
	
	// If closeOnSelect is true, we should close the dropdown
	// but selectItem might have already toggled it if it was a distinct action?
	// In UICombobox.logic.ts: selectItem sets isOptionsOpen = !closeOnSelect
	// So it should be handled there!
	
	// However, selectItem expects a ComboboxItem (TDataRow).
	// UITree returns a node object which should be compatible.
}
</script>

<style lang="scss" scoped>
.UITreePicker__tree-container {
	padding: 10px;
	max-height: 400px;
	overflow-y: auto;
	min-width: 250px; // Ensure tree has some width
}


</style>
