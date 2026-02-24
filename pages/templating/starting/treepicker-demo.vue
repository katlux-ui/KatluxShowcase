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
				div(style="margin-top: 10px")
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
				div(style="margin-top: 10px")
					strong Selected: 
					span {{ comboSelection ? comboSelection.name : 'None' }}
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { CAPITreeClientDataProvider } from '@katlux/providers/services/DataProvider/CAPITreeClientDataProvider.ts'
import { CFlatClientDataProvider } from '@katlux/providers/services/DataProvider/CFlatClientDataProvider.ts'
import KTreePicker from '@katlux/toolkit/templates/default/components/KTreePicker/KTreePicker.vue'
import KCombobox from '@katlux/toolkit/templates/default/components/KCombobox/KCombobox.vue'
import KPanel from '@katlux/toolkit/templates/default/components/KPanel/KPanel.vue'
import KGrid from '@katlux/toolkit/templates/default/components/KGrid/KGrid.vue'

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
