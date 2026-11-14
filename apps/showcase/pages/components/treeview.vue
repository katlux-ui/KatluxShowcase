<template lang="pug">
.page-container
	h1 TreeView
	p.api-description Use the KTreeView component to display hierarchical data in a rich, multi-column grid layout with filtering, sorting, and row/bulk actions.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="1. CAPITreeClientDataProvider (Client-side Tree)")
			template(#showcase)
				p.description Fetches all data from API, builds tree and paginates client-side. Best for small-medium datasets.
				KGrid.search-container(align="center")
					KTextbox(v-model="nameFilter1" placeholder="Filter by Name..." showClear)
					KTextbox(v-model="typeFilter1" placeholder="Filter by Type..." showClear)
					KCombobox.search-combobox(
						:dataProvider="_searchProvider1"
						labelField="name"
						v-model="selectedNode1"
						placeholder="Search Node..."
						searchbox
						clearable
						multiSelect
						maxSelectedDisplay="3"
					)
					KButton(@click="openCreateModal" type="primary") Create
				KTreeView(
					:dataProvider="_apiTreeClientProvider"
					:columns="_columns"
					:treeColumnIndex="1"
					:bulkActions="_bulkActions1"
					:rowActions="_rowActions1"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CAPITreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
						treeProvider.setAPIUrl('/api/treeDataList')

						const bulkActions: IKDatatableAction[] = [
						  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
						  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => treeProvider.delete(rows) }
						]

						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="columns"
						  :treeColumnIndex="1"
						  :bulkActions="bulkActions"
						  :rowActions="rowActions"
						)

		ShowcaseViewer(title="2. CTreeClientDataProvider (Static Data)")
			template(#showcase)
				p.description Uses static data passed via setData(). Purely client-side tree processing.
				KGrid.search-container(align="center")
					KTextbox(v-model="nameFilter" placeholder="Filter by Name..." showClear)
					KTextbox(v-model="typeFilter" placeholder="Filter by Type..." showClear)
					KCombobox.search-combobox(
						:dataProvider="_searchProvider"
						labelField="name"
						v-model="selectedNode"
						placeholder="Search Node..."
						searchbox
						clearable
						multiSelect
						maxSelectedDisplay="3"
					)
					KButton(@click="_treeClientProvider.refresh()") Refresh
				KTreeView(
					:dataProvider="_treeClientProvider"
					:columns="_columns"
					:treeColumnIndex="1"
					:bulkActions="_bulkActions2"
					:rowActions="_rowActions2"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
						treeProvider.setData([...staticData])

						const bulkActions: IKDatatableAction[] = [
						  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
						  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => { /* delete logic */ } }
						]

						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="columns"
						  :treeColumnIndex="1"
						  :bulkActions="bulkActions"
						  :rowActions="rowActions"
						)

		ShowcaseViewer(title="3. CAPITreeServerDataProvider (Server-side Tree)")
			template(#showcase)
				p.description Server handles tree building, visibility, and pagination. Best for large datasets.
				KGrid.search-container(align="center")
					KTextbox(v-model="nameFilter3" placeholder="Filter by Name..." showClear)
					KTextbox(v-model="typeFilter3" placeholder="Filter by Type..." showClear)
					KCombobox.search-combobox(
						:dataProvider="_searchProvider3"
						labelField="name"
						v-model="selectedNode3"
						placeholder="Search Node..."
						searchbox
						clearable
						multiSelect
						maxSelectedDisplay="3"
					)
				KTreeView(
					:dataProvider="_apiTreeServerProvider"
					:columns="_columns"
					:treeColumnIndex="1"
					:bulkActions="_bulkActions3"
					:rowActions="_rowActions3"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CAPITreeServerDataProvider({ idKey: 'id', parentKey: 'parentId' })
						treeProvider.setAPIUrl('/api/treeDataList')

						const bulkActions: IKDatatableAction[] = [
						  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
						  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => treeProvider.delete(rows) }
						]

						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="columns"
						  :treeColumnIndex="1"
						  :bulkActions="bulkActions"
						  :rowActions="rowActions"
						)

		ShowcaseViewer(title="4. Massive Hierarchy Virtualization (5,000+ Nodes)")
			template(#showcase)
				p.description Demonstrates flat-index virtual scrolling with indentation preserved, rendering 5,000+ nodes using only ~20–30 mounted DOM elements, supporting bulk selection.
				KTreeView(
					:dataProvider="_virtualTreeProvider"
					:columns="_virtualColumns"
					:treeColumnIndex="0"
					:bulkActions="_virtualBulkActions"
					:virtualScroll="true"
					:itemHeight="36"
					:viewportHeight="420"
					:buffer="5"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const treeProvider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: false
						})
						treeProvider.setData(massiveHierarchyNodes)

						const bulkActions: IKDatatableAction[] = [
						  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
						  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => console.log('Delete:', rows) }
						]

						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="columns"
						  :treeColumnIndex="0"
						  :bulkActions="bulkActions"
						  :virtualScroll="true"
						  :itemHeight="36"
						  :viewportHeight="420"
						  :buffer="5"
						)

		ShowcaseViewer(title="5. Zero-Trust Encrypted TreeView (Client-Side Field Encryption)")
			template(#showcase)
				p.description Demonstrates a multi-column hierarchical grid powered by #[code CTreeClientDataProvider] with client-side AES-GCM field encryption. Sensitive organizational columns (Security Lead, Clearance Code, Operating Budget) remain encrypted at rest in #[code allData], while #[code KTreeView] seamlessly renders decrypted column values as nodes expand.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust Hierarchical Grid Security Console
						.status-badges
							span.badge.badge-encrypted Total Hierarchy Entities: {{ encryptedTreeViewNodes.length }} (Encrypted)
							span.badge.badge-decrypted Active Visible Nodes: {{ encryptedTreeViewModelProvider.allVisibleRows?.length || 0 }} (Decrypted)
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive In-Memory Entity (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code {{ sampleEncryptedTreeViewNode }}
							.inspector-box
								.inspector-title
									span Active Visible Entity (Rendered by #[code KTreeView])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code {{ sampleDecryptedTreeViewNode }}
					KTreeView(
						:dataProvider="encryptedTreeViewModelProvider"
						:columns="encryptedTreeViewColumns"
						:treeColumnIndex="0"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize tree data provider with AES-GCM field encryption
						const treeProvider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: true,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['securityLead', 'clearanceCode', 'budget']
						  }
						})

						// 2. Ingest hierarchical corporate entities
						await treeProvider.setData(classifiedDivisions)

						// 3. KTreeView is completely encryption-agnostic
						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="[
						    { field: 'entity', header: 'Division / Unit' },
						    { field: 'securityLead', header: 'Lead Officer' },
						    { field: 'clearanceCode', header: 'Clearance Code' },
						    { field: 'budget', header: 'Allocated Budget' }
						  ]"
						  :treeColumnIndex="0"
						)

		//- Shared Create/Edit Modal
		KModal(ref="modalRef")
			template(#header)
				div(v-if="modalMode === 'create'") Create Item
				div(v-else) Edit Item
			template(#content)
				KGrid(direction="column")
					KTextbox(v-model="formData.name" placeholder="Item Name")
					KGrid(gap="10")
						KRadiobox(v-model="formData.type" value="folder") Folder
						KRadiobox(v-model="formData.type" value="file") File
						KRadiobox(v-model="formData.type" value="image") Image
			template(#footer)
				KGrid(columns="2" justify="space-between")
					KButton(@click="closeModal" type="secondary") Cancel
					KButton(@click="saveItem" type="primary") Save

		//- Move Item Modal
		KModal(ref="moveModalRef")
			template(#header) Move Item
			template(#content)
				KGrid(direction="column" gap="10")
					p Select a new parent for: <strong>{{ sourceMoveNode?.name }}</strong>
					KTextbox(v-model="moveSearchFilter" placeholder="Search target folder..." showClear)
					KTreeView(
						:dataProvider="_moveTreeProvider"
						:columns="[{ field: 'name', header: 'Name', width: '100%' }]"
						:treeColumnIndex="0"
						:rowActions="_moveRowActions"
					)
			template(#footer)
				KGrid(columns="1")
					KButton(@click="closeMoveModal" type="secondary") Cancel
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KTreeView component using these attributes.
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
							td Required. Manages nested tree logic and pagination
						tr
							td columns
							td 
								NuxtLink(to="/components/interfaces/ITreeViewColumn") ITreeViewColumn[]
							td -
							td Required. The column definitions for the grid
						tr
							td treeColumnIndex
							td number
							td 0
							td Which column should render the arrow expansion icons
						tr
							td idKey
							td string
							td 'id'
							td Object property containing the unique row ID
						tr
							td parentKey
							td string
							td 'parentId'
							td Object property indicating the parent row ID
						tr
							td rowActions
							td 
								NuxtLink(to="/components/interfaces/IKDatatableAction") IKDatatableAction[]
							td []
							td Action buttons aligned at the end of each row
						tr
							td bulkActions
							td 
								NuxtLink(to="/providers/interfaces/IKDatatableAction") IKDatatableAction[]
							td []
							td Appears when checkboxes select multiple rows
						tr
							td expandedByDefault
							td boolean
							td false
							td Whether nodes start off expanded
						tr
							td expandedNodes (v-model:expandedNodes)
							td (string | number)[] | Set&lt;string | number&gt;
							td []
							td Array or Set of expanded node IDs with two-way binding
						tr
							td selectedRows
							td any[]
							td []
							td Currently selected rows (supports v-model:selectedRows)
						tr
							td selectAll
							td boolean
							td false
							td Select-all toggle state (supports v-model:selectAll)
						tr
							td headerSlots
							td Record&lt;string, any&gt;
							td null
							td Manual mapping of header slots (internal/advanced)
						tr
							td cellSlots
							td Record&lt;string, any&gt;
							td {}
							td Manual mapping of cell slots (internal/advanced)
						tr
							td filter (v-model:filter)
							td 
								NuxtLink(to="/providers/types/IDataFilter") IDataFilter | null
							td undefined
							td Active filter definition forwarded to datatable and bulk actions with two-way sync
						tr
							td virtualScroll
							td boolean
							td false
							td Enable virtual windowing to project massive hierarchies efficiently
						tr
							td itemHeight
							td number
							td 40
							td Row height in pixels for virtual projection calculations
						tr
							td viewportHeight
							td number
							td 500
							td Height of the virtual tree scrollable viewport in pixels
						tr
							td buffer
							td number
							td 5
							td Extra off-screen tree rows rendered above and below viewport
			KPanel
				template(#header) Events
				p.api-description Listen to component selection and toggle state changes.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td @update:selectedRows
							td Triggered when the selection of tree rows changes (Array&lt;any&gt;)
						tr
							td @update:selectAll
							td Triggered when the "Select All" toggle state changes (boolean)
						tr
							td @update:expandedNodes
							td Triggered when node expansion changes (for v-model:expandedNodes)
						tr
							td @update:filter
							td Triggered when filter changes (IDataFilter | null)
						tr
							td @node-toggle
							td Triggered when a node is expanded or collapsed (nodeId: string | number)
			KPanel
				template(#header) Slots
				p.api-description Customize individual columns and headers.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td cell-[fieldName]
							td Custom render slot for a specific column field (Props: row, field, value)
						tr
							td header-[fieldName]
							td Custom render slot for a specific column header (Props: field)
			KPanel
				template(#header) [Interface] ITreeViewColumn
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td field
							td string
							td The data property to display in this column
						tr
							td header
							td string
							td The label shown in the header row
						tr
							td width
							td string
							td CSS width for the column (e.g. '100px', '20%')
						tr
							td component
							td string
							td Optional Vue component name for custom rendering
						tr
							td componentProps
							td any
							td Optional props passed to the custom component
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@katlux/providers'
import { CAPITreeClientDataProvider } from '@katlux/providers'
import { CAPITreeServerDataProvider } from '@katlux/providers'
import { CFlatClientDataProvider } from '@katlux/providers'
import { CAPIFlatClientDataProvider } from '@katlux/providers'
import { CAPIFlatServerDataProvider } from '@katlux/providers'
import { ECacheStrategy, EDataFilterOperator } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { ref, reactive, watch, onMounted } from 'vue'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

// Static tree data for CTreeClientDataProvider
const _staticTreeData = [
	{ id: 1, parentId: null, name: 'Root Folder', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: 'Document.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: 'Subfolder', size: '-', type: 'folder', modified: '2026-01-12' },
	{ id: 4, parentId: 3, name: 'Nested.txt', size: '5 KB', type: 'file', modified: '2026-01-11' },
	{ id: 5, parentId: null, name: 'Another Root', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: 'Image.jpg', size: '2 MB', type: 'image', modified: '2026-01-19' },
]

// Virtual Tree Provider (5,000 items)
const generate5kHierarchy = () => {
	const nodes: Array<{ id: number; parentId: number | null; name: string; type: string; size: string }> = []
	let id = 1
	for (let r = 1; r <= 20; r++) {
		const rootId = id++
		nodes.push({ id: rootId, parentId: null, name: `Department ${r}`, type: 'folder', size: '-' })
		for (let c = 1; c <= 10; c++) {
			const catId = id++
			nodes.push({ id: catId, parentId: rootId, name: `Team ${r}.${c}`, type: 'folder', size: '-' })
			for (let item = 1; item <= 24; item++) {
				const itemId = id++
				nodes.push({ id: itemId, parentId: catId, name: `Resource ${r}.${c}.${item}`, type: 'file', size: `${(item * 12) % 500 + 10} KB` })
			}
		}
	}
	return nodes
}
const _virtualTreeProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: false
})
_virtualTreeProvider.setData(generate5kHierarchy())
const _virtualColumns = [
	{ field: 'name', header: 'Hierarchy Item', width: '60%' },
	{ field: 'type', header: 'Type', width: '20%' },
	{ field: 'size', header: 'Size', width: '20%' }
]

// Search Provider for Example 2
const selectedNode = ref()
const nameFilter = ref('')
const typeFilter = ref('')
const _searchProvider = new CFlatClientDataProvider({ pageSize: 100 })
_searchProvider.setData(_staticTreeData)

watch([selectedNode, nameFilter, typeFilter], ([selected, name, type]) => {
	const filters: import('@katlux/providers').IDataFilter[] = []

	// 1. Name Filter
	if (name) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { name },
			active: true
		})
	}

	// 2. Type Filter
	if (type) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { type },
			active: true
		})
	}

	// 3. Selection Filter (OR logic for multiple selections)
	if (selected) {
		if (Array.isArray(selected) && selected.length > 0) {
			const orFilters = selected.map((item: any) => ({
				operator: EDataFilterOperator.Equal,
				field: { id: item.id },
				active: true
			}))
			filters.push({
				operator: EDataFilterOperator.Or,
				field: orFilters,
				active: true
			})
		} else if (!Array.isArray(selected) && selected.id) {
			filters.push({
				operator: EDataFilterOperator.Equal,
				field: { id: selected.id },
				active: true
			})
		}
	}

	// Combine all into main AND filter
	const filter = {
		operator: EDataFilterOperator.And,
		field: filters,
		active: filters.length > 0
	}

	_treeClientProvider.setFilter(filter)
})

// Shared columns
const _columns = [
	{ field: 'type', header: 'Type', width: '80px' },
	{ field: 'name', header: 'Name', width: '300px' },
	{ field: 'size', header: 'Size', width: '100px' },
	{ field: 'modified', header: 'Modified', width: '120px' },
]

// --------------------------------------------------------
// MODAL STATE & LOGIC
// --------------------------------------------------------
const modalRef = ref()
const moveModalRef = ref()

const modalMode = ref<'create' | 'edit'>('create')
const formData = reactive({
	id: null as number | null,
	parentId: null as number | null,
	name: '',
	type: 'folder'
})

const openCreateModal = () => {
	modalMode.value = 'create'
	formData.id = null
	formData.parentId = null // Default to root or selected logic if implemented
	formData.name = ''
	formData.type = 'folder'
	modalRef.value?.openModal()
}

const openEditModal = (row: any) => {
	modalMode.value = 'edit'
	formData.id = row.id
	formData.parentId = row.parentId
	formData.name = row.name
	formData.type = row.type
	modalRef.value?.openModal()
}

const closeModal = () => {
	modalRef.value?.closeModal()
}

const saveItem = async () => {
	try {
		if (modalMode.value === 'create') {
			await _apiTreeClientProvider.create({ ...formData })
			alert('Created successfully')
		} else {
			await _apiTreeClientProvider.update({ ...formData })
			alert('Updated successfully')
		}
		closeModal()
	} catch (e) {
		console.error('Save failed', e)
		alert('Save failed')
	}
}

// --------------------------------------------------------
// MOVE MODAL STATE & LOGIC
// --------------------------------------------------------
const sourceMoveNode = ref<any>(null)
const moveSearchFilter = ref('')

const _moveTreeProvider = new CAPITreeServerDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: false,
	paginateBy: 'all', // Server handles pagination logic
	pageSize: 20,
	SSR: false,
	cacheStrategy: ECacheStrategy.Memory
})
_moveTreeProvider.setAPIUrl('/api/treeDataList')

// Configure Search for Move Modal
watch(moveSearchFilter, (val) => {
	if (val) {
		const filter: import('@katlux/providers').IDataFilter = {
			operator: EDataFilterOperator.In,
			field: { name: val },
			active: true
		}
		_moveTreeProvider.setFilter(filter)
	} else {
		_moveTreeProvider.setFilter(null)
	}
})

const openMoveModal = (row: any) => {
	sourceMoveNode.value = row
	moveSearchFilter.value = ''
	moveModalRef.value?.openModal()
	// Refresh provider to ensure fresh state
	_moveTreeProvider.setCurrentPage(1)
	_moveTreeProvider.loadPageData()
}

const closeMoveModal = () => {
	moveModalRef.value?.closeModal()
	sourceMoveNode.value = null
}

const handleMoveSelection = async (targetRow: any) => {
	if (!sourceMoveNode.value) return

	// Basic validation: Cannot move to self
	if (targetRow.id === sourceMoveNode.value.id) {
		alert('Cannot move an item to itself.')
		return
	}

	// Cannot move to immediate parent (no-op)
	if (targetRow.id === sourceMoveNode.value.parentId) {
		alert('Item is already in this folder.')
		return
	}
	
	// API call to update parentId
	try {
		await _apiTreeClientProvider.update({
			id: sourceMoveNode.value.id,
			parentId: targetRow.id
		})
		
		alert(`Moved '${sourceMoveNode.value.name}' to '${targetRow.name}'`)
		
		// Refresh main providers
		_apiTreeClientProvider.setCurrentPage(1)
		_apiTreeClientProvider.loadPageData() // Refresh client provider
		
		_apiTreeServerProvider.setCurrentPage(1)
		_apiTreeServerProvider.loadPageData() // Refresh server provider if needed

		closeMoveModal()
	} catch (e) {
		console.error('Move failed', e)
		alert('Move failed')
	}
}

const _moveRowActions: IKDatatableAction[] = [
	{
		label: 'Select',
		action: (row: any) => handleMoveSelection(row)
	}
]

// --------------------------------------------------------
// Example 1 ACTIONS (API Client)
// --------------------------------------------------------
const _rowActions1: IKDatatableAction[] = [
	{
		label: 'Edit',
		action: (row: any) => openEditModal(row)
	},
	{
		label: 'Move',
		action: (row: any) => openMoveModal(row)
	},
	{
		label: 'Delete',
		action: async (row: any) => {
			if (!confirm(`Are you sure you want to delete 1 item(s)?`)) return
			try {
				await _apiTreeClientProvider.delete([row])
				alert('Deleted successfully')
			} catch (e) {
				console.error('Delete failed', e)
				alert('Delete failed')
			}
		}
	}
]
const _bulkActions1: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: async (rows: any[]) => {
			if (!confirm(`Are you sure you want to delete ${rows.length} item(s)?`)) return
			try {
				await _apiTreeClientProvider.delete(rows)
				alert('Deleted successfully')
			} catch (e) {
				console.error('Delete failed', e)
				alert('Delete failed')
			}
		}
	},
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[]) => {
			console.log('Exporting client tree items:', rows)
		}
	}
]

// --------------------------------------------------------
// Example 2 ACTIONS (Static)
// --------------------------------------------------------
const _rowActions2: IKDatatableAction[] = [
	{
		label: 'Delete',
		action: (row: any) => {
			if (!confirm(`Are you sure you want to delete 1 item(s)?`)) return
			
			// Filter out deleted items from the local static data source
			const ids = [row].map(item => item.id)
			const idSet = new Set(ids)
			const newData = _staticTreeData.filter(item => !idSet.has(item.id))
			
			// Update the static source reference
			_staticTreeData.length = 0
			_staticTreeData.push(...newData)
			
			_treeClientProvider.setData(_staticTreeData)
			alert('Deleted from static data')
		}
	}
]
const _bulkActions2: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: any[]) => {
			if (!confirm(`Are you sure you want to delete ${rows.length} item(s)?`)) return
			const ids = rows.map(item => item.id)
			const idSet = new Set(ids)
			const newData = _staticTreeData.filter(item => !idSet.has(item.id))
			_staticTreeData.length = 0
			_staticTreeData.push(...newData)
			_treeClientProvider.setData(_staticTreeData)
			alert('Deleted from static data')
		}
	},
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[]) => {
			console.log('Exporting static tree items:', rows)
		}
	}
]

// --------------------------------------------------------
// Example 3 ACTIONS (API Server)
// --------------------------------------------------------
const _rowActions3: IKDatatableAction[] = [
	{
		label: 'Move',
		action: (row: any) => openMoveModal(row)
	},
	{
		label: 'Delete',
		action: async (row: any) => {
			if (!confirm(`Are you sure you want to delete 1 item(s)?`)) return
			try {
				await _apiTreeServerProvider.delete([row])
				alert('Deleted successfully')
			} catch (e) {
				console.error('Delete failed', e)
				alert('Delete failed')
			}
		}
	}
]
const _bulkActions3: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: async (rows: any[]) => {
			if (!confirm(`Are you sure you want to delete ${rows.length} item(s)?`)) return
			try {
				await _apiTreeServerProvider.delete(rows)
				alert('Deleted successfully')
			} catch (e) {
				console.error('Delete failed', e)
				alert('Delete failed')
			}
		}
	},
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[]) => {
			console.log('Exporting server tree items:', rows)
		}
	}
]

// --------------------------------------------------------
// Example 4 ACTIONS (Virtual Scrolling)
// --------------------------------------------------------
const _virtualBulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[], selectAll: boolean) => {
			console.log('Exporting virtual nodes:', rows.length, 'selectAll:', selectAll)
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: any[], selectAll: boolean) => {
			console.log('Deleting virtual nodes:', rows.length, 'selectAll:', selectAll)
		}
	}
]

// ============================================
// Example 1: CAPITreeClientDataProvider
// ============================================
const _apiTreeClientProvider = new CAPITreeClientDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: true,
	paginateBy: 'all',
	pageSize: 10,
	SSR: true,
	cacheStrategy: ECacheStrategy.ServerSession,
	cacheLifetime: 60 * 60 * 1000,
})
_apiTreeClientProvider.setAPIUrl('/api/treeDataList')

// Search Provider for Example 1
const selectedNode1 = ref()
const nameFilter1 = ref('')
const typeFilter1 = ref('')
// Using Client API Flat Provider to get all data (since API returns all if no expand params)
const _searchProvider1 = new CAPIFlatClientDataProvider({ pageSize: 100 })
_searchProvider1.setAPIUrl('/api/treeDataList')

watch([selectedNode1, nameFilter1, typeFilter1], ([selected, name, type]) => {
	const filters: import('@katlux/providers').IDataFilter[] = []

	// 1. Name Filter
	if (name) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { name },
			active: true
		})
	}

	// 2. Type Filter
	if (type) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { type },
			active: true
		})
	}

	// 3. Selection Filter
	if (selected) {
		if (Array.isArray(selected) && selected.length > 0) {
			const orFilters = selected.map((item: any) => ({
				operator: EDataFilterOperator.Equal,
				field: { id: item.id },
				active: true
			}))
			filters.push({
				operator: EDataFilterOperator.Or,
				field: orFilters,
				active: true
			})
		} else if (!Array.isArray(selected) && selected.id) {
			filters.push({
				operator: EDataFilterOperator.Equal,
				field: { id: selected.id },
				active: true
			})
		}
	}

	const filter = {
		operator: EDataFilterOperator.And,
		field: filters,
		active: filters.length > 0
	}
	_apiTreeClientProvider.setFilter(filter)
})

// ============================================
// Example 2: CTreeClientDataProvider
// ============================================
const _treeClientProvider = new CTreeClientDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: false,
	paginateBy: 'all',
	pageSize: 10
})
_treeClientProvider.setData(_staticTreeData)

// ============================================
// Example 3: CAPITreeServerDataProvider
// ============================================
const _apiTreeServerProvider = new CAPITreeServerDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: true,
	paginateBy: 'all',
	pageSize: 10,
	SSR: false,
	cacheStrategy: ECacheStrategy.Memory
})
_apiTreeServerProvider.setAPIUrl('/api/treeDataList')

// Search Provider for Example 3
const selectedNode3 = ref()
const nameFilter3 = ref('')
const typeFilter3 = ref('')
// Using Server API Flat Provider to fetch matches from server (or all data if API allows)
const _searchProvider3 = new CAPIFlatServerDataProvider({ pageSize: 100 })
_searchProvider3.setAPIUrl('/api/treeDataList')

watch([selectedNode3, nameFilter3, typeFilter3], ([selected, name, type]) => {
	const filters: import('@katlux/providers').IDataFilter[] = []

	// 1. Name Filter
	if (name) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { name },
			active: true
		})
	}

	// 2. Type Filter
	if (type) {
		filters.push({
			operator: EDataFilterOperator.In,
			field: { type },
			active: true
		})
	}

	// 3. Selection Filter
	if (selected) {
		if (Array.isArray(selected) && selected.length > 0) {
			const orFilters = selected.map((item: any) => ({
				operator: EDataFilterOperator.Equal,
				field: { id: item.id },
				active: true
			}))
			filters.push({
				operator: EDataFilterOperator.Or,
				field: orFilters,
				active: true
			})
		} else if (!Array.isArray(selected) && selected.id) {
			filters.push({
				operator: EDataFilterOperator.Equal,
				field: { id: selected.id },
				active: true
			})
		}
	}

	const filter = {
		operator: EDataFilterOperator.And,
		field: filters,
		active: filters.length > 0
	}
	_apiTreeServerProvider.setFilter(filter)
})

// ============================================
// Example 5: Zero-Trust Encrypted TreeView
// ============================================
const encryptedTreeViewColumns = [
	{ field: 'entity', header: 'Division / Unit' },
	{ field: 'securityLead', header: 'Security Officer' },
	{ field: 'clearanceCode', header: 'Clearance Code' },
	{ field: 'budget', header: 'Operating Budget' }
]

const encryptedTreeViewNodes = [
	{ id: 1, parentId: null, entity: 'Defense Systems Group', securityLead: 'Gen. Samantha Cross', clearanceCode: 'LVL-5-COSMIC', budget: '$42,500,000' },
	{ id: 2, parentId: 1, entity: 'Quantum Cryptography Lab', securityLead: 'Dr. Aris Thorne', clearanceCode: 'LVL-5-QUANTUM', budget: '$18,200,000' },
	{ id: 3, parentId: 2, entity: 'Key Distribution Mesh', securityLead: 'Ingrid Lindholm', clearanceCode: 'LVL-4-RESTRICTED', budget: '$6,400,000' },
	{ id: 4, parentId: 1, entity: 'Autonomous Fleet Ops', securityLead: 'Cmdr. Vance Miller', clearanceCode: 'LVL-4-RESTRICTED', budget: '$12,800,000' },
	{ id: 5, parentId: null, entity: 'Corporate Identity Tier', securityLead: 'Elena Rostova', clearanceCode: 'LVL-3-CONFIDENTIAL', budget: '$8,100,000' },
	{ id: 6, parentId: 5, entity: 'Zero-Trust Gateways', securityLead: 'Marcus Vance', clearanceCode: 'LVL-3-CONFIDENTIAL', budget: '$3,900,000' }
]

const encryptedTreeViewModelProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['securityLead', 'clearanceCode', 'budget']
	}
})

const sampleEncryptedTreeViewNode = ref('Encrypting hierarchical corporate entities...')
const sampleDecryptedTreeViewNode = ref('Decrypting visible tree grid slice...')

const syncTreeViewEncryptionInspector = () => {
	const inactive = encryptedTreeViewModelProvider.allData?.[2]
	if (inactive) {
		sampleEncryptedTreeViewNode.value = JSON.stringify({
			id: (inactive as any).id,
			entity: (inactive as any).entity,
			securityLead: (inactive as any).securityLead,
			clearanceCode: (inactive as any).clearanceCode,
			budget: (inactive as any).budget
		}, null, 2)
	}
	const active = (encryptedTreeViewModelProvider as any).allVisibleRows?.[0] || encryptedTreeViewModelProvider.pageData?.[0]
	if (active) {
		sampleDecryptedTreeViewNode.value = JSON.stringify({
			id: (active as any).id,
			entity: (active as any).entity,
			securityLead: (active as any).securityLead,
			clearanceCode: (active as any).clearanceCode,
			budget: (active as any).budget
		}, null, 2)
	}
}

encryptedTreeViewModelProvider.subscribe(() => {
	syncTreeViewEncryptionInspector()
})

onMounted(async () => {
	await encryptedTreeViewModelProvider.setData(encryptedTreeViewNodes)
	syncTreeViewEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.description {
	margin-bottom: 12px;
	color: var(--font-color-secondary);
	font-size: 14px;
}
.search-container {
	margin-bottom: 12px;
}
.search-combobox {
	width: 300px;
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
