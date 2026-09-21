<template lang="pug">
h1 TreePicker
p.api-description Use the KTreePicker component to select values from hierarchical data within a dropdown combobox.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" flexChild)
					KPanel
						KGrid(direction="column")
							KGrid(direction="row")
								KCheckbox(v-model="isMultiSelect") Multi-select
								KCheckbox(v-model="hasSearch") Search

							KTreePicker(label="Example Label" 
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
							div.selected-output
								strong Selected: 
								span(v-if="!isMultiSelect") {{ selectedNode ? selectedNode.name : 'None' }}
								div(v-else)
									div(v-for="item in selectedNode" :key="item.id") {{ item.name }}

					KPanel
						template(#header) Validation States
						KGrid(direction="column")
							.showcase-validation-controls
								.control-field.state-selector
									label State
									KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
								.control-field.message-input
									label message
									KTextbox(v-model="validText" placeholder="Enter validation message")
							KTreePicker(
								v-model="validSelected"
								:dataProvider="treeDataProvider"
								idKey="id"
								parentKey="parentId"
								labelField="name"
								placeholder="Validation feedback on tree picker"
								:validation="validState"
								:validationText="validText"
							)

					KPanel
						template(#header) Virtual Scrolling TreePicker (5,000 Nodes)
						KGrid(direction="column")
							p.description Select from a massive 5,000-node organizational hierarchy with high-performance virtual scrolling.
							KTreePicker(
								label="Select from 5,000 Org Nodes"
								v-model="virtualSelectedNode"
								:dataProvider="virtualTreeDataProvider"
								idKey="id"
								parentKey="parentId"
								labelField="name"
								iconField="icon"
								placeholder="Select node..."
								:virtualScroll="true"
								:itemHeight="32"
								:viewportHeight="320"
								:buffer="6"
								searchbox
							)
							div.selected-output
								strong Selected: 
								span {{ virtualSelectedNode ? (virtualSelectedNode.name || virtualSelectedNode) : 'None' }}
			template(#code)
				CodeBlock
					pre.
						// 1. Setup Tree Data Provider
						const provider = new CAPITreeClientDataProvider()
						provider.setData([...])

						// 2. Use Component
						KTreePicker(
						  v-model="selected"
						  :dataProvider="provider"
						  labelField="name"
						  placeholder="Select..."
						)
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTreePicker component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td label
									td string
									td ''
									td There will be a label.
								tr
									td dataProvider
									td 
										NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
									td -
									td Required. Data provider supplying tree structured items
								tr
									td modelValue (v-model)
									td any
									td null
									td The currently selected node(s)
								tr
									td labelField
									td string
									td -
									td Required. Property from data object to use as the label
								tr
									td valueField
									td string
									td null
									td Optional. Property used for v-model binding (falls back to idKey)
								tr
									td idKey
									td string
									td 'id'
									td Unique identifier field for tree nodes
								tr
									td parentKey
									td string
									td 'parentId'
									td Field used to identify the parent of a node
								tr
									td iconField
									td string
									td -
									td Optional. Field used to display an icon next to the node label
								tr
									td placeholder
									td string
									td 'Select...'
									td Input placeholder text
								tr
									td searchPlaceholder
									td string
									td 'Search...'
									td Search input placeholder text
								tr
									td multiSelect
									td boolean
									td false
									td Enables selection of multiple nodes
								tr
									td searchbox
									td boolean
									td false
									td Shows a search input inside the dropdown
								tr
									td searchtext (v-model:searchtext)
									td string
									td ''
									td Live search filter text with two-way binding
								tr
									td expandedNodes (v-model:expandedNodes)
									td Set&lt;string | number&gt; | (string | number)[]
									td undefined
									td Set or array of expanded node IDs with two-way binding
								tr
									td closeOnSelect
									td boolean
									td true
									td Closes the dropdown automatically when a selection is made
								tr
									td isOptionsOpen (v-model)
									td boolean
									td false
									td Controls the visibility of the dropdown
								tr
									td fullWidth
									td boolean
									td true
									td Whether the dropdown should match at least the anchor width
								tr
									td disabled
									td boolean
									td false
									td Disables user interaction
								tr
									td loading
									td boolean
									td false
									td Triggers a loading state overlay
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the picker.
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
									td 300
									td Height in pixels of the virtual scrolling container
								tr
									td buffer
									td number
									td 5
									td Number of buffer items rendered outside the viewport
					KPanel
						template(#header) Events
						p.api-description Listen to KTreePicker events.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td any
									td Emitted when selected node changes (for v-model)
								tr
									td update:isOptionsOpen
									td boolean
									td Emitted when options dropdown opens or closes
								tr
									td update:searchtext
									td string
									td Emitted when search text changes (for v-model:searchtext)
								tr
									td update:expandedNodes
									td (string | number)[]
									td Emitted when branch nodes expand or collapse (for v-model:expandedNodes)
								tr
									td change
									td any
									td Emitted when selected node changes
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { CTreeClientDataProvider } from '@katlux/providers'

const isMultiSelect = ref(false)
const hasSearch = ref(false)
const selectedNode = ref(null)

const validState = ref<any>(null)
const validText = ref('Please select a valid node')
const validSelected = ref(null)

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
const treeDataProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true
})

const treeData = [
	{ id: 1, parentId: null, name: 'Root 1', icon: 'folder' },
	{ id: 2, parentId: 1, name: 'Child 1.1', icon: 'file' },
	{ id: 3, parentId: 1, name: 'Child 1.2', icon: 'file' },
	{ id: 4, parentId: null, name: 'Root 2', icon: 'folder' },
	{ id: 5, parentId: 4, name: 'Child 2.1', icon: 'file' },
	{ id: 6, parentId: null, name: 'Root 3', icon: 'folder' },
	{ id: 7, parentId: 6, name: 'Deep Tree', icon: 'folder' },
	{ id: 8, parentId: 7, name: 'Leaf 3.1.1', icon: 'file' },
]
treeDataProvider.setData(treeData)

const virtualSelectedNode = ref<any>(null)
const virtualTreeDataProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	pageSize: 10000,
	expandedByDefault: true
})

const generate5000PickerNodes = () => {
	const nodes: Array<{ id: number; parentId: number | null; name: string; icon: string }> = []
	let id = 1
	for (let r = 1; r <= 50; r++) {
		const rootId = id++
		nodes.push({ id: rootId, parentId: null, name: `Region ${r}`, icon: 'folder' })
		for (let c = 1; c <= 10; c++) {
			const catId = id++
			nodes.push({ id: catId, parentId: rootId, name: `Branch ${r}.${c}`, icon: 'folder' })
			for (let item = 1; item <= 9; item++) {
				const itemId = id++
				nodes.push({ id: itemId, parentId: catId, name: `Office ${r}.${c}.${item}`, icon: 'file' })
			}
		}
	}
	return nodes
}
virtualTreeDataProvider.setData(generate5000PickerNodes())
</script>

<style lang="scss" scoped>
.selected-output {
	margin-top: 10px;
}
</style>
