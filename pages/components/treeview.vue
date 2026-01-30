<template lang="pug">
UIPanel
	template(#header) File System TreeView Example
	UITreeView(
		:dataProvider="_dataProvider"
		:columns="_columns"
		:treeColumnIndex="1"
		parentKey="parentId"
		idKey="id"
		:bulkActions="_bulkActions"
		:rowActions="_rowActions"
		:expandedByDefault="true"
	)
</template>

<script lang="ts" setup>
import { CClientSideDataProvider } from '@nui/providers/services/DataProvider/CClientSideDataProvider'
import type { ITreeViewColumn, IBulkAction, IRowAction } from '@nui/toolkit/components/UITreeView/UITreeView.logic'

// Sample hierarchical file system data
const _data = [
	{ id: 1, parentId: null, name: '📁 Documents', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: '📄 Resume.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: '📄 CoverLetter.docx', size: '45 KB', type: 'file', modified: '2026-01-12' },
	
	{ id: 4, parentId: null, name: '📁 Projects', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 5, parentId: 4, name: '📁 WebApp', size: '-', type: 'folder', modified: '2026-01-18' },
	{ id: 6, parentId: 5, name: '📄 index.html', size: '15 KB', type: 'file', modified: '2026-01-18' },
	{ id: 7, parentId: 5, name: '📄 styles.css', size: '8 KB', type: 'file', modified: '2026-01-17' },
	{ id: 8, parentId: 5, name: '📄 app.js', size: '32 KB', type: 'file', modified: '2026-01-19' },
	
	{ id: 9, parentId: 4, name: '📁 MobileApp', size: '-', type: 'folder', modified: '2026-01-16' },
	{ id: 10, parentId: 9, name: '📄 MainActivity.java', size: '28 KB', type: 'file', modified: '2026-01-14' },
	{ id: 11, parentId: 9, name: '📄 AndroidManifest.xml', size: '5 KB', type: 'file', modified: '2026-01-13' },
	
	{ id: 12, parentId: null, name: '📁 Photos', size: '-', type: 'folder', modified: '2026-01-25' },
	{ id: 13, parentId: 12, name: '📁 Vacation', size: '-', type: 'folder', modified: '2026-01-22' },
	{ id: 14, parentId: 13, name: '🖼️ beach.jpg', size: '2.5 MB', type: 'image', modified: '2026-01-21' },
	{ id: 15, parentId: 13, name: '🖼️ sunset.jpg', size: '3.1 MB', type: 'image', modified: '2026-01-21' },
	{ id: 16, parentId: 12, name: '📁 Family', size: '-', type: 'folder', modified: '2026-01-24' },
	{ id: 17, parentId: 16, name: '🖼️ birthday.jpg', size: '1.8 MB', type: 'image', modified: '2026-01-23' },
]

// Create data provider and set data
const _dataProvider = new CClientSideDataProvider()
_dataProvider.pageSize.value = 1000 // Set large page size to show all tree data
_dataProvider.setData(_data)

// Define columns
const _columns: ITreeViewColumn[] = [
	{ field: 'type', header: 'Type', width: '80px' },
	{ field: 'name', header: 'Name', width: '300px' },
	{ field: 'size', header: 'Size', width: '100px' },
	{ field: 'modified', header: 'Modified', width: '120px' },
]

// Bulk actions
const _bulkActions: IBulkAction[] = [
	{
		label: 'Delete',
		icon: 'trash',
		action: (rows) => {
			console.log('Delete selected:', rows)
			alert(`Delete ${rows.length} items`)
		},
	},
	{
		label: 'Move',
		icon: 'folder',
		action: (rows) => {
			console.log('Move selected:', rows)
			alert(`Move ${rows.length} items`)
		},
	},
]

// Row actions
const _rowActions: IRowAction[] = [
	{
		label: 'Edit',
		icon: 'edit',
		action: (row) => {
			console.log('Edit:', row)
			alert(`Edit: ${row.name}`)
		},
	},
	{
		label: 'Delete',
		icon: 'trash',
		action: (row) => {
			console.log('Delete:', row)
			alert(`Delete: ${row.name}`)
		},
	},
]
</script>

<style lang="scss" scoped>
</style>
