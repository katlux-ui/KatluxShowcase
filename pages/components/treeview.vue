<template lang="pug">
UIGrid(:flex-child="true")
	//- Example 1: API Tree Client Provider
	UIPanel
		template(#header) 1. CAPITreeClientDataProvider (Client-side Tree)
		p.description Fetches all data from API, builds tree and paginates client-side. Best for small-medium datasets.
		UITreeView(
			:dataProvider="_apiTreeClientProvider"
			:columns="_columns"
			:treeColumnIndex="1"
			:bulkActions="_bulkActions"
			:rowActions="_rowActions"
		)

	//- Example 2: Tree Client Provider (static data)
	UIPanel
		template(#header) 2. CTreeClientDataProvider (Static Data)
		p.description Uses static data passed via setData(). Purely client-side tree processing.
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
import { ECacheStrategy } from '@nui/providers/services/types'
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
</script>

<style lang="scss" scoped>
.description {
	margin-bottom: 12px;
	color: #666;
	font-size: 14px;
}
</style>
