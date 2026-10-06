<template lang="pug">
h1 Tree
p.api-description Use the KTree component to display hierarchical data in a collapsible tree structure.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Client-side Tree (CTreeClientDataProvider)")
			template(#showcase)
				p.description Simple collapsible tree with client-side data.
				KTree(
					:dataProvider="_cTreeClientProvider"
					labelField="name"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
						treeProvider.setData([...data])
						KTree(:dataProvider="treeProvider" labelField="name")

		ShowcaseViewer(title="Server-side Tree (CAPITreeServerDataProvider)")
			template(#showcase)
				p.description Tree that fetches children on expand from server.
				KTree(
					:dataProvider="_apiTreeServerProvider"
					labelField="name"
				)
					template(#item="{ node, data }")
						.custom-node
							KIcon(v-if="data.type === 'folder'" iconname="folder" width="16" height="16")
							KIcon(v-else-if="data.type === 'file'" iconname="file" width="16" height="16")
							span.node-text {{ data.name }} 
							small.node-id (ID: {{ node.id }})
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CAPITreeServerDataProvider({ idKey: 'id', parentKey: 'parentId' })
						treeProvider.setAPIUrl('/api/treeDataList')
						KTree(:dataProvider="treeProvider" labelField="name")

		ShowcaseViewer(title="Selectable Tree (Selectable Mode)")
			template(#showcase)
				p.description Tree with selection enabled (checkboxes).
				KTree(
					:dataProvider="_cTreeClientProvider"
					labelField="name"
					:selectable="true"
					:isNodeSelected="isNodeSelected"
					@select="toggleSelection"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						KTree(
						  :dataProvider="treeProvider"
						  :selectable="true"
						  :isNodeSelected="isNodeSelected"
						  @select="toggleSelection"
						)

		ShowcaseViewer(title="Virtual Scrolling Tree (5,000 Nodes)")
			template(#showcase)
				p.description High-performance DOM recycling for massive hierarchies (5,000 nodes) with zero lag.
				KTree(
					:dataProvider="_virtualTreeProvider"
					labelField="name"
					iconField="icon"
					:virtualScroll="true"
					:itemHeight="32"
					:viewportHeight="360"
					:buffer="5"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const virtualTreeProvider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: true
						})
						virtualTreeProvider.setData(generate5000Nodes())

						KTree(
						  :dataProvider="virtualTreeProvider"
						  labelField="name"
						  iconField="icon"
						  :virtualScroll="true"
						  :itemHeight="32"
						  :viewportHeight="360"
						  :buffer="5"
						)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KTree component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td dataProvider
							td 
								NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
							td -
							td Required. The provider that supplies the hierarchical data
						tr
							td labelField
							td string
							td 'name'
							td The data object property to display as the node label
						tr
							td iconField
							td string
							td 'icon'
							td The data object property to use for displaying icons
						tr
							td disabled
							td boolean
							td false
							td Disables tree interactions
						tr
							td selectable
							td boolean
							td false
							td Enables node selection (checkboxes)
						tr
							td multiSelect
							td boolean
							td false
							td Controls if multiple nodes can be selected
						tr
							td searchtext (v-model:searchtext)
							td string
							td ''
							td Text to filter/search nodes with two-way binding
						tr
							td modelValue / selectedNode (v-model / v-model:selectedNode)
							td any
							td null
							td Selected node with two-way binding
						tr
							td expandedNodes (v-model:expandedNodes)
							td Set&lt;string | number&gt; | (string | number)[]
							td undefined
							td Set or array of expanded node IDs with two-way binding
						tr
							td isNodeSelected
							td (node: any) => boolean
							td () => false
							td Custom predicate to determine if a node should appear selected
						tr
							td virtualScroll
							td boolean
							td false
							td Enables virtual scrolling with DOM recycling for massive hierarchies
						tr
							td itemHeight
							td number
							td 32
							td Row height in pixels for each tree item in virtual mode
						tr
							td viewportHeight
							td number
							td 400
							td Height in pixels of the scrollable virtual container
						tr
							td buffer
							td number
							td 5
							td Number of additional buffer rows to render above and below viewport
			KPanel
				template(#header) Slots
				p.api-description Customize the content of tree nodes.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td node
							td Primary slot for custom node content (Props: node, data)
						tr
							td item
							td Custom render slot for nodes (Props: node, data)
						tr
							td default
							td Fallback slot for node content (Props: node, data)
			KPanel
				template(#header) Events
				p.api-description Listen to node interactions.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td @update:modelValue
							td Emitted when selected node changes (for v-model)
						tr
							td @update:selectedNode
							td Emitted when selected node changes (for v-model:selectedNode)
						tr
							td @update:expandedNodes
							td Emitted when node expansion changes (for v-model:expandedNodes)
						tr
							td @update:searchtext
							td Emitted when search filter text changes (for v-model:searchtext)
						tr
							td @node-click
							td Emitted when a selectable node is clicked (node: any)
						tr
							td @node-toggle
							td Emitted when a node is expanded or collapsed (nodeId: string | number)
						tr
							td @select
							td Fired when a node or its checkbox is clicked (Payload: row)
			KPanel
				template(#header) Keyboard Navigation (WAI-ARIA Tree View)
				p.api-description Complete keyboard support conforming to the WAI-ARIA Tree View design pattern with roving tabindex.
				table.api-table
					thead
						tr
							th Key
							th Action
					tbody
						tr
							td ArrowRight
							td When closed, expands node without moving focus. When open, moves focus to the first child. On leaf, does nothing.
						tr
							td ArrowLeft
							td When open, collapses node without moving focus. When child or closed, moves focus to parent node.
						tr
							td ArrowDown
							td Moves focus to the next visible node.
						tr
							td ArrowUp
							td Moves focus to the previous visible node.
						tr
							td Home
							td Moves focus to the first visible node in the tree.
						tr
							td End
							td Moves focus to the last visible node in the tree (auto-scrolls virtual viewport).
						tr
							td Enter / Space
							td Selects or toggles the focused node.
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@katlux/providers'
import { CAPITreeServerDataProvider } from '@katlux/providers'
import { ECacheStrategy } from '@katlux/providers'
import { ref } from 'vue'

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

const _apiTreeServerProvider = new CAPITreeServerDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	paginateBy: 'root',
	pageSize: 20
})
_apiTreeServerProvider.setAPIUrl('/api/treeDataList')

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

const _virtualTreeProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	pageSize: 10000,
	expandedByDefault: true
})

const generate5000Nodes = () => {
	const nodes: Array<{ id: number; parentId: number | null; name: string; icon: string }> = []
	let id = 1
	for (let r = 1; r <= 50; r++) {
		const rootId = id++
		nodes.push({ id: rootId, parentId: null, name: `Org Unit ${r}`, icon: 'folder' })
		for (let c = 1; c <= 10; c++) {
			const catId = id++
			nodes.push({ id: catId, parentId: rootId, name: `Department ${r}.${c}`, icon: 'folder' })
			for (let item = 1; item <= 9; item++) {
				const itemId = id++
				nodes.push({ id: itemId, parentId: catId, name: `Resource ${r}.${c}.${item}`, icon: 'file' })
			}
		}
	}
	return nodes
}
_virtualTreeProvider.setData(generate5000Nodes())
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
		color: var(--font-color-secondary);
		margin-left: 4px;
	}
}
.description {
	color: var(--font-color-secondary);
	font-size: 14px;
	margin-bottom: 12px;
}
</style>
