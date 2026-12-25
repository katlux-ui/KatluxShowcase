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
		ShowcaseViewer(title="Zero-Trust Encrypted Tree Hierarchy (CTreeClientDataProvider)")
			template(#showcase)
				p.description Demonstrates end-to-end client-side encryption on a hierarchical tree dataset. Node labels, clearance levels, and classified filenames are encrypted with AES-GCM in provider storage (#[code allData]). As branches are expanded, #[code CTreeClientDataProvider] lazily decrypts the visible tree nodes on the fly. The #[code KTree] component is completely encryption-agnostic.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust Hierarchical Security Console
						.status-badges
							span.badge.badge-encrypted Total Tree Nodes: {{ encryptedTreeNodes.length }} (Encrypted)
							span.badge.badge-decrypted Active Rendered Nodes: {{ encryptedTreeProvider.allVisibleRows?.length || 0 }} (Decrypted)
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive In-Memory Node (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code(tabindex="0") {{ sampleEncryptedTreeNode }}
							.inspector-box
								.inspector-title
									span Active Visible Node (Decrypted for #[code KTree])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleDecryptedTreeNode }}
					KTree(
						:dataProvider="encryptedTreeProvider"
						labelField="name"
						iconField="icon"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize hierarchical provider with AES-GCM field encryption
						const treeProvider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: true,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['name', 'classification']
						  }
						})

						// 2. Ingest hierarchical data: nodes are encrypted in allData
						await treeProvider.setData(classifiedOrgHierarchy)

						// 3. KTree is completely encryption-agnostic
						KTree(
						  :dataProvider="treeProvider"
						  labelField="name"
						  iconField="icon"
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
						tr
							td error
							td Custom error fallback rendered for failed virtual tree rows or failed tree loads (Props: error, row, retry)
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
import { CTreeClientDataProvider, CAPITreeServerDataProvider, type TDataRow } from '@katlux/providers'
import { ref, onMounted } from 'vue'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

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

function isNodeSelected(node: TDataRow) {
	return typeof node.id === 'number' && selectedIds.value.has(node.id)
}

function toggleSelection(node: unknown) {
	if (!node || typeof node !== 'object' || !('id' in node)) return
	const id = (node as TDataRow).id
	if (typeof id !== 'number') return
	if (selectedIds.value.has(id)) {
		selectedIds.value.delete(id)
	} else {
		selectedIds.value.add(id)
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

// Encrypted Tree Provider
const encryptedTreeNodes = [
	{ id: 1, parentId: null, name: 'Project Vault [Top Secret]', icon: 'folder', classification: 'Cosmic Top Secret' },
	{ id: 2, parentId: 1, name: 'Cryptographic Modules', icon: 'folder', classification: 'Restricted' },
	{ id: 3, parentId: 2, name: 'quantum-mesh-cipher.key', icon: 'file', classification: 'Level 5 Encrypted' },
	{ id: 4, parentId: 2, name: 'zero-trust-audit-spec.pdf', icon: 'file', classification: 'Internal Clearance Only' },
	{ id: 5, parentId: 1, name: 'Security Personnel Directory', icon: 'folder', classification: 'Classified Staff' },
	{ id: 6, parentId: 5, name: 'director-rostova-clearance.doc', icon: 'file', classification: 'Eyes Only' },
	{ id: 7, parentId: null, name: 'Public Knowledge Base', icon: 'folder', classification: 'Unclassified' },
	{ id: 8, parentId: 7, name: 'public-api-manifest.json', icon: 'file', classification: 'Public' },
]

const encryptedTreeProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['name', 'classification']
	}
})

const sampleEncryptedTreeNode = ref('Encrypting hierarchical nodes...')
const sampleDecryptedTreeNode = ref('Decrypting visible tree slice...')

const syncTreeEncryptionInspector = () => {
	const inactive = encryptedTreeProvider.allData?.[2]
	if (inactive) {
		sampleEncryptedTreeNode.value = JSON.stringify({
			id: inactive.id,
			parentId: inactive.parentId,
			name: inactive.name,
			classification: inactive.classification
		}, null, 2)
	}
	const active = encryptedTreeProvider.allVisibleRows?.[0] || encryptedTreeProvider.pageData?.[0]
	if (active) {
		sampleDecryptedTreeNode.value = JSON.stringify({
			id: active.id,
			parentId: active.parentId,
			name: active.name,
			classification: active.classification
		}, null, 2)
	}
}

encryptedTreeProvider.subscribe(() => {
	syncTreeEncryptionInspector()
})

onMounted(async () => {
	await encryptedTreeProvider.setData(encryptedTreeNodes)
	syncTreeEncryptionInspector()
})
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
		background: var(--error-color-light);
		color: var(--red-900);
		border: 1px solid var(--red-300);
	}
	&.badge-decrypted {
		background: var(--success-color-light);
		color: var(--green-900);
		border: 1px solid var(--green-300);
	}
	&.badge-info {
		background: var(--info-color-light);
		color: var(--blue-900);
		border: 1px solid var(--blue-300);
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
