<template lang="pug">
KGrid(direction="column")
	//- Example 1: Client-side Tree
	KPanel
		template(#header) Client-side Tree (CTreeClientDataProvider)
		p.description Simple collapsible tree with client-side data.
		KTree(
			:dataProvider="_cTreeClientProvider"
			labelField="name"
		)
			//- No template needed for default plain data rendering (name + icon if available)
			//- But since we removed icons from data, it will just show name.
			//- If we want icons, we might need to add them back or use slot.
			//- Wait, user said "if the template is not provided, there will be default plain data."
			//- So let's show it without template.

	//- Example 2: Server-side Tree
	KPanel
		template(#header) Server-side Tree (CAPITreeServerDataProvider)
		p.description Tree that fetches children on expand from server.
		KTree(
			:dataProvider="_apiTreeServerProvider"
			labelField="name"
		)
			//- Custom item slot example
			template(#item="{ node, data }")
				.custom-node
					KIcon(v-if="data.type === 'folder'" iconname="folder" :width="16" :height="16")
					KIcon(v-else-if="data.type === 'file'" iconname="file" :width="16" :height="16")
					span.node-text {{ data.name }} 
					small.node-id (ID: {{ node.id }})

	//- Example 3: Selectable Tree
	KPanel
		template(#header) Selectable Tree (Selectable Mode)
		p.description Tree with selection enabled (checkboxes).
		KTree(
			:dataProvider="_cTreeClientProvider"
			labelField="name"
			:selectable="true"
			:isNodeSelected="isNodeSelected"
			@select="toggleSelection"
		)
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@katlux/providers/services/DataProvider/CTreeClientDataProvider.ts'
import { CAPITreeServerDataProvider } from '@katlux/providers/services/DataProvider/CAPITreeServerDataProvider.ts'
import { ECacheStrategy } from '@katlux/providers/services/types.ts'
import { ref } from 'vue'

// 1. Client Data Provider Setup
const _staticTreeData = [
	{ id: 1, parentId: null, name: 'Root Folder', type: 'folder' },
	{ id: 2, parentId: 1, name: 'Documents', type: 'folder' },
	{ id: 3, parentId: 2, name: 'Report.pdf', type: 'file' },
	{ id: 4, parentId: 1, name: 'Images', type: 'folder' },
	{ id: 5, parentId: 4, name: 'Logo.png', type: 'file' },
	{ id: 6, parentId: null, name: 'Secondary Root', type: 'folder' },
	{ id: 7, parentId: 6, name: 'Notes.txt', type: 'file' },
]

const _cTreeClientProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
})
_cTreeClientProvider.setData(_staticTreeData)


// 2. Server Data Provider Setup
const _apiTreeServerProvider = new CAPITreeServerDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	paginateBy: 'root',
	pageSize: 20
})
_apiTreeServerProvider.setAPIUrl('/api/treeDataList')

// 3. Selection Logic for Example 3
const selectedIds = ref<Set<number>>(new Set())

function isNodeSelected(node: any) {
	return selectedIds.value.has(node.id)
}

function toggleSelection(node: any) {
	if (selectedIds.value.has(node.id)) {
		selectedIds.value.delete(node.id)
	} else {
		selectedIds.value.add(node.id)
	}
}

</script>

<style lang="scss" scoped>
.custom-node {
	display: flex;
	align-items: center;
	gap: 6px;
	
	.node-text {
		font-weight: 500;
	}
	
	.node-id {
		color: #888;
		margin-left: 4px;
	}
}
</style>
