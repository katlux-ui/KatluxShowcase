<template lang="pug">
KGrid(direction="column" flexChild)
	KPanel
		KGrid(direction="column")
			KGrid(direction="row")
				KCheckbox(v-model="isMultiSelect") Multi-select
				KCheckbox(v-model="hasSearch") Search

			KTreePicker(
				v-model="selectedNode"
				:dataProvider="treeDataProvider"
				idKey="id"
				parentKey="parentId"
				labelField="name"
				iconField="icon"
				:closeOnSelect="!isMultiSelect"
				placeholder="Select a node..."
				:multiSelect="isMultiSelect"
				:searchbox="hasSearch"
			)
			div(style="margin-top: 10px")
				strong Selected: 
				span(v-if="!isMultiSelect") {{ selectedNode ? selectedNode.name : 'None' }}
				div(v-else)
					div(v-for="item in selectedNode" :key="item.id") {{ item.name }}

</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CAPITreeClientDataProvider } from '@katlux/providers/services/DataProvider/CAPITreeClientDataProvider.ts'
import KCheckbox from '@katlux/toolkit/components/KCheckbox/KCheckbox.global.vue'

// Tree Picker Data
const isMultiSelect = ref(false)
const hasSearch = ref(false)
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
</script>

<style lang="scss">
.KTreePicker-demo {
	background-color: var(--neutral-100);
}
</style>
