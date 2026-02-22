<template lang="pug">
UIPanel(padding="20px")
	UIGrid(gap="20px" direction="column")
		h1 UITreePicker Demo

		UIGrid(gap="20px")
			UIPanel(flex="1")
				h3 Single Selection
				UITreePicker(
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

			UIPanel(flex="1")
				h3 Standard Combobox (Regression Test)
				UICombobox(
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
import { CAPITreeClientDataProvider } from '@nui/providers/services/DataProvider/CAPITreeClientDataProvider.ts'
import { CFlatClientDataProvider } from '@nui/providers/services/DataProvider/CFlatClientDataProvider.ts'
import UITreePicker from '@nui/toolkit/templates/default/components/UITreePicker/UITreePicker.vue'
import UICombobox from '@nui/toolkit/templates/default/components/UICombobox/UICombobox.vue'
import UIPanel from '@nui/toolkit/templates/default/components/UIPanel/UIPanel.vue'
import UIGrid from '@nui/toolkit/templates/default/components/UIGrid/UIGrid.vue'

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
