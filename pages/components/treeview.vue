<template lang="pug">
UIGrid(:flex-child="true")
	//- Example 1: API Tree Client Provider
	UIPanel
		template(#header) 1. CAPITreeClientDataProvider (Client-side Tree)
		p.description Fetches all data from API, builds tree and paginates client-side. Best for small-medium datasets.
		UIGrid.search-container(align="center")
			UITextbox(v-model="nameFilter1" placeholder="Filter by Name..." showClear)
			UITextbox(v-model="typeFilter1" placeholder="Filter by Type..." showClear)
			UICombobox.search-combobox(
				:dataProvider="_searchProvider1"
				labelField="name"
				v-model="selectedNode1"
				placeholder="Search Node..."
				searchbox
				clearable
				multiSelect
				maxSelectedDisplay="3"
			)
			UIButton(@click="openCreateModal" variant="primary") Create
		UITreeView(
			:dataProvider="_apiTreeClientProvider"
			:columns="_columns"
			:treeColumnIndex="1"
			:bulkActions="_bulkActions1"
			:rowActions="_rowActions1"
		)

		//- Shared Create/Edit Modal
		UIModal(:opened="modalOpen" @close="closeModal")
			template(#header)
				div(v-if="modalMode === 'create'") Create Item
				div(v-else) Edit Item
			template(#content)
				UIGrid(direction="column")
					UITextbox(v-model="formData.name" label="Name" placeholder="Item Name")
					UIGrid(style="--grid-gap: 10px")
						UIRadiobox(v-model="formData.type" value="folder") Folder
						UIRadiobox(v-model="formData.type" value="file") File
						UIRadiobox(v-model="formData.type" value="image") Image
			template(#footer)
				UIGrid(columns="2" gap="10px")
					UIButton(@click="closeModal" variant="secondary") Cancel
					UIButton(@click="saveItem" variant="primary") Save

		//- Move Item Modal
		UIModal(:opened="moveModalOpen" @close="closeMoveModal")
			template(#header) Move Item
			template(#content)
				UIGrid(direction="column" gap="10px")
					p Select a new parent for: <strong>{{ sourceMoveNode?.name }}</strong>
					UITextbox(v-model="moveSearchFilter" placeholder="Search target folder..." showClear)
					UITreeView(
						:dataProvider="_moveTreeProvider"
						:columns="[{ field: 'name', header: 'Name', width: '100%' }]"
						:treeColumnIndex="0"
						:rowActions="_moveRowActions"
					)
			template(#footer)
				UIGrid(columns="1")
					UIButton(@click="closeMoveModal" variant="secondary") Cancel

	UIPanel
		template(#header) 2. CTreeClientDataProvider (Static Data)
		p.description Uses static data passed via setData(). Purely client-side tree processing.
		UIGrid.search-container(align="center")
			UITextbox(v-model="nameFilter" placeholder="Filter by Name..." showClear)
			UITextbox(v-model="typeFilter" placeholder="Filter by Type..." showClear)
			UICombobox.search-combobox(
				:dataProvider="_searchProvider"
				labelField="name"
				v-model="selectedNode"
				placeholder="Search Node..."
				searchbox
				clearable
				multiSelect
				maxSelectedDisplay="3"
			)
		UITreeView(
			:dataProvider="_treeClientProvider"
			:columns="_columns"
			:treeColumnIndex="1"
			:rowActions="_rowActions2"
		)

	//- Example 3: API Tree Server Provider
	UIPanel
		template(#header) 3. CAPITreeServerDataProvider (Server-side Tree)
		p.description Server handles tree building, visibility, and pagination. Best for large datasets. Pagination: {{ _apiTreeServerProvider.paginateBy }}
		UIGrid.search-container(align="center")
			UITextbox(v-model="nameFilter3" placeholder="Filter by Name..." showClear)
			UITextbox(v-model="typeFilter3" placeholder="Filter by Type..." showClear)
			UICombobox.search-combobox(
				:dataProvider="_searchProvider3"
				labelField="name"
				v-model="selectedNode3"
				placeholder="Search Node..."
				searchbox
				clearable
				multiSelect
				maxSelectedDisplay="3"
			)
		UITreeView(
			:dataProvider="_apiTreeServerProvider"
			:columns="_columns"
			:treeColumnIndex="1"
			:bulkActions="_bulkActions3"
			:rowActions="_rowActions3"
		)
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@nui/providers/services/DataProvider/CTreeClientDataProvider.ts'
import { CAPITreeClientDataProvider } from '@nui/providers/services/DataProvider/CAPITreeClientDataProvider.ts'
import { CAPITreeServerDataProvider } from '@nui/providers/services/DataProvider/CAPITreeServerDataProvider.ts'
import { CFlatClientDataProvider } from '@nui/providers/services/DataProvider/CFlatClientDataProvider.ts'
import { CAPIFlatClientDataProvider } from '@nui/providers/services/DataProvider/CAPIFlatClientDataProvider.ts'
import { CAPIFlatServerDataProvider } from '@nui/providers/services/DataProvider/CAPIFlatServerDataProvider.ts'
import { ECacheStrategy, EDataFilterOperator } from '@nui/providers/services/types.ts'
import type { IUIDatatableAction } from '@nui/providers/services/types.ts'
import { ref, reactive, watch } from 'vue'

// Static tree data for CTreeClientDataProvider
const _staticTreeData = [
	{ id: 1, parentId: null, name: 'Root Folder', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: 'Document.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: 'Subfolder', size: '-', type: 'folder', modified: '2026-01-12' },
	{ id: 4, parentId: 3, name: 'Nested.txt', size: '5 KB', type: 'file', modified: '2026-01-11' },
	{ id: 5, parentId: null, name: 'Another Root', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: 'Image.jpg', size: '2 MB', type: 'image', modified: '2026-01-19' },
]

// Search Provider for Example 2
const selectedNode = ref()
const nameFilter = ref('')
const typeFilter = ref('')
const _searchProvider = new CFlatClientDataProvider({ pageSize: 100 })
_searchProvider.setData(_staticTreeData)

watch([selectedNode, nameFilter, typeFilter], ([selected, name, type]) => {
	const filters: import('@nui/providers/services/types').IDataFilter[] = []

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
const modalOpen = ref(false)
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
	modalOpen.value = true
}

const openEditModal = (row: any) => {
	modalMode.value = 'edit'
	formData.id = row.id
	formData.parentId = row.parentId
	formData.name = row.name
	formData.type = row.type
	modalOpen.value = true
}

const closeModal = () => {
	modalOpen.value = false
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
const moveModalOpen = ref(false)
const sourceMoveNode = ref<any>(null)
const moveSearchFilter = ref('')

const _moveTreeProvider = new CAPITreeServerDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: false,
	paginateBy: 'all', // Server handles pagination logic
	pageSize: 20,
	SSR: false,
	cacheStrategy: ECacheStrategy.Memory,
	urlPageParam: 'page'
})
_moveTreeProvider.setAPIUrl('/api/treeDataList')

// Configure Search for Move Modal
watch(moveSearchFilter, (val) => {
	if (val) {
		const filter: import('@nui/providers/services/types').IDataFilter = {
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
	moveModalOpen.value = true
	// Refresh provider to ensure fresh state
	_moveTreeProvider.currentPage.value = 1
	_moveTreeProvider.loadPageData()
}

const closeMoveModal = () => {
	moveModalOpen.value = false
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
		_apiTreeClientProvider.currentPage.value = 1
		_apiTreeClientProvider.loadPageData() // Refresh client provider
		
		_apiTreeServerProvider.currentPage.value = 1
		_apiTreeServerProvider.loadPageData() // Refresh server provider if needed

		closeMoveModal()
	} catch (e) {
		console.error('Move failed', e)
		alert('Move failed')
	}
}

const _moveRowActions: IUIDatatableAction[] = [
	{
		label: 'Select',
		action: (row: any) => handleMoveSelection(row)
	}
]

// --------------------------------------------------------
// Example 1 ACTIONS (API Client)
// --------------------------------------------------------
const _rowActions1: IUIDatatableAction[] = [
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
const _bulkActions1: IUIDatatableAction[] = [
	{
		label: 'Delete',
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
	}
]

// --------------------------------------------------------
// Example 2 ACTIONS (Static)
// --------------------------------------------------------
const _rowActions2: IUIDatatableAction[] = [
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
// Static usually doesn't need bulk actions in this demo but we can add
const _bulkActions2 = undefined

// --------------------------------------------------------
// Example 3 ACTIONS (API Server)
// --------------------------------------------------------
const _rowActions3: IUIDatatableAction[] = [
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
const _bulkActions3: IUIDatatableAction[] = [
	{
		label: 'Delete',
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
	cacheStrategy: ECacheStrategy.Session,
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
	const filters: import('@nui/providers/services/types').IDataFilter[] = []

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
	cacheStrategy: ECacheStrategy.Memory,
	urlPageParam: 'page'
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
	const filters: import('@nui/providers/services/types').IDataFilter[] = []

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
</script>

<style lang="scss" scoped>
.description {
	margin-bottom: 12px;
	color: #666;
	font-size: 14px;
}
.search-container {
	margin-bottom: 12px;
}
.search-combobox {
	width: 300px;
}
</style>
