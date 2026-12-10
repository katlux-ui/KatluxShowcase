<template lang="pug">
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
</template>

<script lang="ts" setup>
import {
	CTreeClientDataProvider,
	CAPITreeClientDataProvider,
	CAPITreeServerDataProvider,
	CFlatClientDataProvider,
	CAPIFlatClientDataProvider,
	CAPIFlatServerDataProvider,
	ECacheStrategy,
	EDataFilterOperator,
	type IKDatatableAction
} from '@katlux/providers'
import { ref, reactive, watch } from 'vue'
import {
	STATIC_TREE_DATA,
	TREE_VIEW_COLUMNS,
	VIRTUAL_TREE_COLUMNS,
	generate5kHierarchy,
	buildTreeFilter
} from '~/data/treeViewExamples'

const _staticTreeData = STATIC_TREE_DATA.map(row => ({ ...row }))
const _columns = TREE_VIEW_COLUMNS
const _virtualColumns = VIRTUAL_TREE_COLUMNS

const _virtualTreeProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: false
})
_virtualTreeProvider.setData(generate5kHierarchy())

const selectedNode = ref()
const nameFilter = ref('')
const typeFilter = ref('')
const _searchProvider = new CFlatClientDataProvider({ pageSize: 100 })
_searchProvider.setData(_staticTreeData)

const _treeClientProvider = new CTreeClientDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: false,
	paginateBy: 'all',
	pageSize: 10
})
_treeClientProvider.setData(_staticTreeData)

watch([selectedNode, nameFilter, typeFilter], ([selected, name, type]) => {
	_treeClientProvider.setFilter(buildTreeFilter(selected, name, type))
})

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
	formData.parentId = null
	formData.name = ''
	formData.type = 'folder'
	modalRef.value?.openModal()
}

const openEditModal = (row: TTreeRow) => {
	modalMode.value = 'edit'
	formData.id = row.id
	formData.parentId = row.parentId
	formData.name = row.name
	formData.type = row.type
	modalRef.value?.openModal()
}

const closeModal = () => modalRef.value?.closeModal()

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

type TTreeRow = {
	id: number
	parentId: number | null
	name: string
	type: string
	size?: string
	modified?: string
}

const sourceMoveNode = ref<TTreeRow | null>(null)
const moveSearchFilter = ref('')

const _moveTreeProvider = new CAPITreeServerDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: false,
	paginateBy: 'all',
	pageSize: 20,
	SSR: false,
	cacheStrategy: ECacheStrategy.Memory
})
_moveTreeProvider.setAPIUrl('/api/treeDataList')

watch(moveSearchFilter, (val) => {
	_moveTreeProvider.setFilter(val
		? { operator: EDataFilterOperator.In, field: { name: val }, active: true }
		: null)
})

const openMoveModal = (row: TTreeRow) => {
	sourceMoveNode.value = row
	moveSearchFilter.value = ''
	moveModalRef.value?.openModal()
	_moveTreeProvider.setCurrentPage(1)
	_moveTreeProvider.loadPageData()
}

const closeMoveModal = () => {
	moveModalRef.value?.closeModal()
	sourceMoveNode.value = null
}

const handleMoveSelection = async (targetRow: TTreeRow) => {
	if (!sourceMoveNode.value) return
	if (targetRow.id === sourceMoveNode.value.id) return alert('Cannot move an item to itself.')
	if (targetRow.id === sourceMoveNode.value.parentId) return alert('Item is already in this folder.')

	try {
		await _apiTreeClientProvider.update({ id: sourceMoveNode.value.id, parentId: targetRow.id })
		alert(`Moved '${sourceMoveNode.value.name}' to '${targetRow.name}'`)
		_apiTreeClientProvider.setCurrentPage(1)
		_apiTreeClientProvider.loadPageData()
		_apiTreeServerProvider.setCurrentPage(1)
		_apiTreeServerProvider.loadPageData()
		closeMoveModal()
	} catch (e) {
		console.error('Move failed', e)
		alert('Move failed')
	}
}

const _moveRowActions: IKDatatableAction[] = [
	{ label: 'Select', action: (row: TTreeRow) => handleMoveSelection(row) }
]

const createApiDeleteAction = (
	provider: { delete: (rows: Record<string, unknown>[]) => Promise<void> },
	_multiple: boolean
) => async (target: TTreeRow | TTreeRow[]) => {
	const rows = Array.isArray(target) ? target : [target]
	if (!confirm(`Are you sure you want to delete ${rows.length} item(s)?`)) return
	try {
		await provider.delete(rows)
		alert('Deleted successfully')
	} catch (e) {
		console.error('Delete failed', e)
		alert('Delete failed')
	}
}

const _apiTreeClientProvider = new CAPITreeClientDataProvider({
	parentKey: 'parentId',
	idKey: 'id',
	expandedByDefault: true,
	paginateBy: 'all',
	pageSize: 10,
	SSR: true,
	cacheStrategy: ECacheStrategy.ServerSession,
	cacheLifetime: 60 * 60 * 1000
})
_apiTreeClientProvider.setAPIUrl('/api/treeDataList')

const selectedNode1 = ref()
const nameFilter1 = defineModel<string>('nameFilter1', { default: '' })
const typeFilter1 = ref('')
const _searchProvider1 = new CAPIFlatClientDataProvider({ pageSize: 100 })
_searchProvider1.setAPIUrl('/api/treeDataList')

watch([selectedNode1, nameFilter1, typeFilter1], ([selected, name, type]) => {
	_apiTreeClientProvider.setFilter(buildTreeFilter(selected, name, type))
})

const _rowActions1: IKDatatableAction[] = [
	{ label: 'Edit', action: (row: TTreeRow) => openEditModal(row) },
	{ label: 'Move', action: (row: TTreeRow) => openMoveModal(row) },
	{ label: 'Delete', action: createApiDeleteAction(_apiTreeClientProvider, false) }
]
const _bulkActions1: IKDatatableAction[] = [
	{ label: 'Delete Selected', icon: 'trash', type: 'danger', action: createApiDeleteAction(_apiTreeClientProvider, true) },
	{ label: 'Export Selected', icon: 'download', type: 'primary', action: (rows: TTreeRow[]) => console.log('Exporting client tree items:', rows) }
]

const deleteStaticRows = (rows: TTreeRow[]) => {
	if (!confirm(`Are you sure you want to delete ${rows.length} item(s)?`)) return
	const idSet = new Set(rows.map(item => item.id))
	const newData = _staticTreeData.filter(item => !idSet.has(item.id))
	_staticTreeData.length = 0
	_staticTreeData.push(...newData)
	_treeClientProvider.setData(_staticTreeData)
	alert('Deleted from static data')
}

const _rowActions2: IKDatatableAction[] = [
	{ label: 'Delete', action: (row: TTreeRow) => deleteStaticRows([row]) }
]
const _bulkActions2: IKDatatableAction[] = [
	{ label: 'Delete Selected', icon: 'trash', type: 'danger', action: deleteStaticRows },
	{ label: 'Export Selected', icon: 'download', type: 'primary', action: (rows: TTreeRow[]) => console.log('Exporting static tree items:', rows) }
]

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

const selectedNode3 = ref()
const nameFilter3 = ref('')
const typeFilter3 = ref('')
const _searchProvider3 = new CAPIFlatServerDataProvider({ pageSize: 100 })
_searchProvider3.setAPIUrl('/api/treeDataList')

watch([selectedNode3, nameFilter3, typeFilter3], ([selected, name, type]) => {
	_apiTreeServerProvider.setFilter(buildTreeFilter(selected, name, type))
})

const _rowActions3: IKDatatableAction[] = [
	{ label: 'Move', action: (row: TTreeRow) => openMoveModal(row) },
	{ label: 'Delete', action: createApiDeleteAction(_apiTreeServerProvider, false) }
]
const _bulkActions3: IKDatatableAction[] = [
	{ label: 'Delete Selected', icon: 'trash', type: 'danger', action: createApiDeleteAction(_apiTreeServerProvider, true) },
	{ label: 'Export Selected', icon: 'download', type: 'primary', action: (rows: TTreeRow[]) => console.log('Exporting server tree items:', rows) }
]

const _virtualBulkActions: IKDatatableAction[] = [
	{ label: 'Export Selected', icon: 'download', type: 'primary', action: (rows: TTreeRow[], selectAll: boolean) => console.log('Exporting virtual nodes:', rows.length, 'selectAll:', selectAll) },
	{ label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows: TTreeRow[], selectAll: boolean) => console.log('Deleting virtual nodes:', rows.length, 'selectAll:', selectAll) }
]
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
</style>
