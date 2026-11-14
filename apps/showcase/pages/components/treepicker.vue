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

		ShowcaseViewer(title="Zero-Trust Encrypted TreePicker (Client-Side Field Encryption)")
			template(#showcase)
				p.description Demonstrates selecting hierarchical security nodes from a tree data provider where node names and confidential vault codes are encrypted with AES-GCM at rest. As dropdown tree branches are expanded, #[code CTreeClientDataProvider] lazily decrypts the nodes on the fly. The #[code KTreePicker] component is completely encryption-agnostic.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust TreePicker Security Console
						.status-badges
							span.badge.badge-encrypted Total Tree Nodes: {{ encryptedPickerNodes.length }} (Encrypted)
							span.badge.badge-decrypted Selected Node: {{ selectedEncryptedNode?.name || selectedEncryptedNode || 'None' }}
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive In-Memory Node (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code {{ sampleEncryptedPickerNode }}
							.inspector-box
								.inspector-title
									span Active Picked Node (Decrypted for #[code KTreePicker])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code {{ sampleDecryptedPickerNode }}
					KTreePicker(
						label="Select Classified Security Department"
						v-model="selectedEncryptedNode"
						:dataProvider="encryptedPickerProvider"
						idKey="id"
						parentKey="parentId"
						labelField="name"
						iconField="icon"
						placeholder="Select confidential node..."
						searchbox
						closeOnSelect
					)
					div.selected-output
						strong Selected Node: 
						span {{ selectedEncryptedNode ? (selectedEncryptedNode.name || selectedEncryptedNode) : 'None' }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize tree data provider with AES-GCM field encryption
						const provider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: true,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['name', 'vaultCode']
						  }
						})

						// 2. Ingest hierarchical data: stored encrypted in allData
						await provider.setData(classifiedTreeData)

						// 3. KTreePicker is completely encryption-agnostic
						KTreePicker(
						  v-model="selectedNode"
						  :dataProvider="provider"
						  idKey="id"
						  parentKey="parentId"
						  labelField="name"
						  iconField="icon"
						  searchbox
						  closeOnSelect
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
									td update:scrollState
									td { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }
									td Emitted when virtual scroll pagination state updates
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { CTreeClientDataProvider } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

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

// Encrypted TreePicker Provider
const encryptedPickerNodes = [
	{ id: 1, parentId: null, name: 'Directorate of Intelligence', icon: 'folder', vaultCode: 'SEC-DIR-001' },
	{ id: 2, parentId: 1, name: 'Signal Cryptanalysis Division', icon: 'folder', vaultCode: 'SEC-SIG-042' },
	{ id: 3, parentId: 2, name: 'Quantum Cipher Suite', icon: 'file', vaultCode: 'CIPHER-KEY-99' },
	{ id: 4, parentId: 1, name: 'Special Activities Field Office', icon: 'folder', vaultCode: 'SEC-SAF-108' },
	{ id: 5, parentId: 4, name: 'Encrypted Comms Hub', icon: 'file', vaultCode: 'COMMS-SEC-77' },
	{ id: 6, parentId: null, name: 'Strategic Planning Operations', icon: 'folder', vaultCode: 'SEC-STR-200' }
]

const encryptedPickerProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['name', 'vaultCode']
	}
})

const selectedEncryptedNode = ref<any>(null)
const sampleEncryptedPickerNode = ref('Encrypting in-memory hierarchy...')
const sampleDecryptedPickerNode = ref('Decrypting selected picker node...')

const syncPickerEncryptionInspector = () => {
	const inactive = encryptedPickerProvider.allData?.[2]
	if (inactive) {
		sampleEncryptedPickerNode.value = JSON.stringify({
			id: (inactive as any).id,
			parentId: (inactive as any).parentId,
			name: (inactive as any).name,
			vaultCode: (inactive as any).vaultCode
		}, null, 2)
	}
	const active = selectedEncryptedNode.value || (encryptedPickerProvider as any).allVisibleRows?.[0]
	if (active) {
		sampleDecryptedPickerNode.value = JSON.stringify({
			id: (active as any).id,
			parentId: (active as any).parentId,
			name: (active as any).name,
			vaultCode: (active as any).vaultCode
		}, null, 2)
	}
}

encryptedPickerProvider.subscribe(() => {
	syncPickerEncryptionInspector()
})

onMounted(async () => {
	await encryptedPickerProvider.setData(encryptedPickerNodes)
	syncPickerEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.selected-output {
	margin-top: 10px;
}

.encryption-status-card {
	background: var(--surface-card, #ffffff);
	border: 1px solid var(--border-color-default, #e2e8f0);
	border-radius: var(--border-radius-lg, 12px);
	padding: 16px 20px;
	margin-bottom: 8px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}
.status-header {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--font-color-primary, #0f172a);
	font-size: 15px;
}
.status-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin: 12px 0 16px;
}
.badge {
	padding: 4px 10px;
	border-radius: 9999px;
	font-size: 12px;
	font-weight: 600;
	&.badge-encrypted {
		background: rgba(239, 68, 68, 0.12);
		color: #dc2626;
		border: 1px solid rgba(239, 68, 68, 0.25);
	}
	&.badge-decrypted {
		background: rgba(16, 185, 129, 0.12);
		color: #059669;
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: #2563eb;
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
}
.inspector-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: 16px;
}
.inspector-box {
	background: #0f172a;
	border: 1px solid #1e293b;
	border-radius: 8px;
	padding: 12px 14px;
}
.inspector-title {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 11px;
	font-weight: 600;
	color: #94a3b8;
	margin-bottom: 8px;
	code {
		background: #1e293b;
		color: #38bdf8;
		padding: 1px 4px;
		border-radius: 4px;
	}
}
.status-tag {
	font-size: 10px;
	font-weight: 700;
	padding: 2px 6px;
	border-radius: 4px;
	text-transform: uppercase;
	letter-spacing: 0.5px;
	&.tag-encrypted {
		background: #7f1d1d;
		color: #fca5a5;
	}
	&.tag-decrypted {
		background: #064e3b;
		color: #6ee7b7;
	}
}
.inspector-code {
	margin: 0;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	font-size: 11px;
	line-height: 1.45;
	background: #090d16 !important;
	color: #f1f5f9 !important;
	border: 1px solid #1e293b;
	border-radius: 6px;
	padding: 10px 12px;
	max-height: 160px;
	overflow-y: auto;
	white-space: pre-wrap;
	word-break: break-all;
}
</style>
