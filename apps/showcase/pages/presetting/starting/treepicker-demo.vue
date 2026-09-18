<template lang="pug">
KPanel(padding="20px")
	KGrid(gap="20px" direction="column")
		h1 KTreePicker Demo

		KGrid(gap="20px")
			KPanel(flex="1")
				h3 Single Selection
				KTreePicker(
					v-model="selectedNode"
					:dataProvider="treeDataProvider"
					:idKey="'id'"
					:parentKey="'parentId'"
					:labelField="'name'"
					:iconField="'icon'"
					:closeOnSelect="true"
					placeholder="Select a node..."
				)
				div.selected-output
					strong Selected: 
					span {{ selectedNode ? selectedNode.name : 'None' }}

			KPanel(flex="1")
				h3 Standard Combobox (Regression Test)
				KCombobox(
					v-model="comboSelection"
					:dataProvider="flatDataProvider"
					labelField="name"
					placeholder="Select an option..."
					searchbox
				)
				div.selected-output
					strong Selected: 
					span {{ comboSelection ? comboSelection.name : 'None' }}
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { CAPITreeClientDataProvider } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'
// Global components are registered automatically in Nuxt
// We only import what we need (providers, etc.)

// Tree Picker Data
const selectedNode = ref(null)
const treeDataProvider = new CAPITreeClientDataProvider()
// Mock data for tree
const treeData = [
	{ id: 1, parentId: null, name: 'Root 1', icon: 'folder' },
	{ id: 2, parentId: 1, name: 'Child 1.1', icon: 'file' },
	{ id: 3, parentId: 1, name: 'Child 1.2', icon: 'file' },
	{ id: 4, parentId: null, name: 'Root 2', icon: 'folder' },
	{ id: 5, parentId: 4, name: 'Child 2.1', icon: 'file' }
]
treeDataProvider.setData(treeData)

// Combobox Data
const comboSelection = ref(null)
const flatDataProvider = new CFlatClientDataProvider()
const flatData = [
	{ id: 1, name: 'Option 1' },
	{ id: 2, name: 'Option 2' },
	{ id: 3, name: 'Option 3' }
]
flatDataProvider.setData(flatData)

</script>

<style lang="scss" scoped>
.selected-output {
	margin-top: 10px;
}
</style>
