<template lang="pug">
UIPanel
	template(#header) File System TreeView Example (Pagination Mode: {{ _dataProvider.paginateBy }})
	UITreeView(
		:dataProvider="_dataProvider"
		:columns="_columns"
		:treeColumnIndex="1"
		:bulkActions="_bulkActions"
		:rowActions="_rowActions"
	)
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@nui/providers/services/DataProvider/CTreeClientDataProvider'
import type { IUIDatatableAction } from '@nui/providers/services/types'

// Sample hierarchical file system data with more items
const _data = [
	// Root 1: Documents
	{ id: 1, parentId: null, name: '📁 Documents', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: '📄 Resume.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: '📄 CoverLetter.docx', size: '45 KB', type: 'file', modified: '2026-01-12' },
	{ id: 4, parentId: 1, name: '📄 Portfolio.pdf', size: '2.5 MB', type: 'file', modified: '2026-01-14' },
	
	// Root 2: Projects
	{ id: 5, parentId: null, name: '📁 Projects', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: '📁 WebApp', size: '-', type: 'folder', modified: '2026-01-18' },
	{ id: 7, parentId: 6, name: '📄 index.html', size: '15 KB', type: 'file', modified: '2026-01-18' },
	{ id: 8, parentId: 6, name: '📄 styles.css', size: '8 KB', type: 'file', modified: '2026-01-17' },
	{ id: 9, parentId: 6, name: '📄 app.js', size: '32 KB', type: 'file', modified: '2026-01-19' },
	{ id: 10, parentId: 5, name: '📁 MobileApp', size: '-', type: 'folder', modified: '2026-01-16' },
	{ id: 11, parentId: 10, name: '📄 MainActivity.java', size: '28 KB', type: 'file', modified: '2026-01-14' },
	{ id: 12, parentId: 10, name: '📄 AndroidManifest.xml', size: '5 KB', type: 'file', modified: '2026-01-13' },
	{ id: 13, parentId: 5, name: '📁 DesktopApp', size: '-', type: 'folder', modified: '2026-01-21' },
	{ id: 14, parentId: 13, name: '📄 main.py', size: '12 KB', type: 'file', modified: '2026-01-20' },
	{ id: 15, parentId: 13, name: '📄 config.json', size: '2 KB', type: 'file', modified: '2026-01-19' },
	
	// Root 3: Photos
	{ id: 16, parentId: null, name: '📁 Photos', size: '-', type: 'folder', modified: '2026-01-25' },
	{ id: 17, parentId: 16, name: '📁 Vacation', size: '-', type: 'folder', modified: '2026-01-22' },
	{ id: 18, parentId: 17, name: '🖼️ beach.jpg', size: '2.5 MB', type: 'image', modified: '2026-01-21' },
	{ id: 19, parentId: 17, name: '🖼️ sunset.jpg', size: '3.1 MB', type: 'image', modified: '2026-01-21' },
	{ id: 20, parentId: 17, name: '🖼️ mountains.jpg', size: '4.2 MB', type: 'image', modified: '2026-01-22' },
	{ id: 21, parentId: 16, name: '📁 Family', size: '-', type: 'folder', modified: '2026-01-24' },
	{ id: 22, parentId: 21, name: '🖼️ birthday.jpg', size: '1.8 MB', type: 'image', modified: '2026-01-23' },
	{ id: 23, parentId: 21, name: '🖼️ wedding.jpg', size: '5.2 MB', type: 'image', modified: '2026-01-24' },
	
	// Root 4: Music
	{ id: 24, parentId: null, name: '📁 Music', size: '-', type: 'folder', modified: '2026-01-26' },
	{ id: 25, parentId: 24, name: '📁 Rock', size: '-', type: 'folder', modified: '2026-01-25' },
	{ id: 26, parentId: 25, name: '🎵 song1.mp3', size: '8 MB', type: 'audio', modified: '2026-01-24' },
	{ id: 27, parentId: 25, name: '🎵 song2.mp3', size: '7.5 MB', type: 'audio', modified: '2026-01-25' },
	{ id: 28, parentId: 24, name: '📁 Jazz', size: '-', type: 'folder', modified: '2026-01-26' },
	{ id: 29, parentId: 28, name: '🎵 smooth.mp3', size: '6 MB', type: 'audio', modified: '2026-01-26' },
	
	// Root 5: Videos
	{ id: 30, parentId: null, name: '📁 Videos', size: '-', type: 'folder', modified: '2026-01-27' },
	{ id: 31, parentId: 30, name: '🎬 tutorial.mp4', size: '150 MB', type: 'video', modified: '2026-01-26' },
	{ id: 32, parentId: 30, name: '🎬 conference.mp4', size: '500 MB', type: 'video', modified: '2026-01-27' },
	
	// Root 6: Downloads
	{ id: 33, parentId: null, name: '📁 Downloads', size: '-', type: 'folder', modified: '2026-01-28' },
	{ id: 34, parentId: 33, name: '📦 package.zip', size: '25 MB', type: 'archive', modified: '2026-01-27' },
	{ id: 35, parentId: 33, name: '📦 installer.exe', size: '45 MB', type: 'executable', modified: '2026-01-28' },
	{ id: 36, parentId: 33, name: '📄 readme.txt', size: '2 KB', type: 'file', modified: '2026-01-28' },
	
	// Root 7: Desktop
	{ id: 37, parentId: null, name: '📁 Desktop', size: '-', type: 'folder', modified: '2026-01-29' },
	{ id: 38, parentId: 37, name: '📄 notes.txt', size: '1 KB', type: 'file', modified: '2026-01-28' },
	{ id: 39, parentId: 37, name: '🔗 shortcut.lnk', size: '1 KB', type: 'link', modified: '2026-01-29' },
	
	// Root 8: Backup
	{ id: 40, parentId: null, name: '📁 Backup', size: '-', type: 'folder', modified: '2026-01-30' },
	{ id: 41, parentId: 40, name: '📦 backup_2026.tar.gz', size: '2 GB', type: 'archive', modified: '2026-01-30' },
]

// Create tree data provider with configuration
// Try changing paginateBy to 'root' to see root-based pagination
const _dataProvider = new CTreeClientDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: true,
	paginateBy: 'root',  // 'all' or 'root'
	pageSize: 10  // Show 3 items per page
})
_dataProvider.setData(_data)

// Define columns
const _columns = [
	{ field: 'type', header: 'Type', width: '80px' },
	{ field: 'name', header: 'Name', width: '300px' },
	{ field: 'size', header: 'Size', width: '100px' },
	{ field: 'modified', header: 'Modified', width: '120px' },
]

// Bulk actions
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

// Row actions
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
</script>

<style lang="scss" scoped>
</style>
