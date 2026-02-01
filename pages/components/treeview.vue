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
		UITreeView(
			:dataProvider="_apiTreeClientProvider"
			:columns="_columns"
			:treeColumnIndex="1"
			:bulkActions="_bulkActions"
			:rowActions="_rowActions"
		)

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
			:rowActions="_rowActions"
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
			:bulkActions="_bulkActions"
			:rowActions="_rowActions"
		)
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@nui/providers/services/DataProvider/CTreeClientDataProvider'
import { CAPITreeClientDataProvider } from '@nui/providers/services/DataProvider/CAPITreeClientDataProvider'
import { CAPITreeServerDataProvider } from '@nui/providers/services/DataProvider/CAPITreeServerDataProvider'
import { CFlatClientDataProvider } from '@nui/providers/services/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '@nui/providers/services/DataProvider/CAPIFlatClientDataProvider'
import { CAPIFlatServerDataProvider } from '@nui/providers/services/DataProvider/CAPIFlatServerDataProvider'
import { ECacheStrategy, EDataFilterOperator } from '@nui/providers/services/types'
import type { IUIDatatableAction } from '@nui/providers/services/types'

// Static tree data for CTreeClientDataProvider
const _staticTreeData = [
	{ id: 1, parentId: null, name: '📁 Root Folder', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: '📄 Document.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: '📁 Subfolder', size: '-', type: 'folder', modified: '2026-01-12' },
	{ id: 4, parentId: 3, name: '📄 Nested.txt', size: '5 KB', type: 'file', modified: '2026-01-11' },
	{ id: 5, parentId: null, name: '📁 Another Root', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: '🖼️ Image.jpg', size: '2 MB', type: 'image', modified: '2026-01-19' },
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

// Shared bulk actions
const _bulkActions: IUIDatatableAction[] = [
	{
		label: 'Delete',
		action: (rows: any[]) => {
			console.log('Delete selected:', rows)
			alert(`Delete ${rows.length} items`)
		},
	},
	{
		label: 'Move',
		action: (rows: any[]) => {
			console.log('Move selected:', rows)
			alert(`Move ${rows.length} items`)
		},
	},
]

// Shared row actions
const _rowActions: IUIDatatableAction[] = [
	{
		label: 'Edit',
		action: (row: any) => {
			console.log('Edit:', row)
			alert(`Edit: ${row.name}`)
		},
	},
	{
		label: 'Delete',
		action: (row: any) => {
			console.log('Delete:', row)
			alert(`Delete: ${row.name}`)
		},
	},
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
