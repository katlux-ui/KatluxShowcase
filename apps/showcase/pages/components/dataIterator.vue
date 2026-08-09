<template lang="pug">
h1 DataIterator
p.api-description Use the KDataIterator component to display data collections flexibly by providing custom row templates while retaining pagination, filtering, and selection capabilities.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Data Iterator")
			template(#showcase)
				KGrid(direction="column" gap="10px" align="stretch")
					KTextbox(v-model="search" placeholder="Search..." showClear)
					KDataIterator(:dataProvider="dataProvider" :rowActions="rowActions" :bulkActions="bulkActions")
						template(#row="{ row }")
							KPanel.iterator-card
								template(#header) {{ row.name }}
								KGrid(justify="space-between" align="center")
									KGrid(gap="15px")
										span.data-id ID: {{ row.id }}
										span.data-email ✉️ {{ row.email }}
									KGrid(gap="10px")
										KTooltip(text="Edit")
											KButton(size="small" iconOnly type="primary" @click="editRecord(row)")
												template(#icon)
													KIcon(iconname="edit" :width="14" :height="14")
										KTooltip(text="Delete")
											KButton(size="small" iconOnly type="danger" @click="deleteRecord(row)")
												template(#icon)
													KIcon(iconname="trash" :width="14" :height="14")
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Setup Data Provider
						const dataProvider = new CAPIFlatServerDataProvider({ pageSize: 10 })
						dataProvider.setAPIUrl('/api/exampleDataList')

						// 2. Use Component with Icon Buttons
						KDataIterator(:dataProvider="dataProvider" :bulkActions="bulkActions")
						  template(#row="{ row }")
						    .my-card
						      span {{ row.name }}
						      KTooltip(text="Edit")
						        KButton(iconOnly type="primary" @click="editRecord(row)")
						          template(#icon)
						            KIcon(iconname="edit" :width="14" :height="14")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDataIterator component using these attributes.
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
									td Required. Provides data and handles pagination/filtering logic
								tr
									td rowActions
									td 
										NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
									td []
									td Array of per-item action definitions passed to row slot
								tr
									td bulkActions
									td 
										NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
									td []
									td Array of bulk action objects
								tr
									td search
									td string
									td ''
									td Triggers internal filtering if wired up (requires consumer filter logic)
								tr
									td itemsPerPage
									td number
									td 10
									td Number of items to display per page
								tr
									td page
									td number
									td 1
									td Current page index
								tr
									td loading
									td boolean
									td false
									td Controls the loading layout visibility
					KPanel
						template(#header) Slots
						table.api-table
							thead
								tr
									th Name
									th Props
									th Description
							tbody
								tr
									td default
									td { row, index }
									td Default slot to render individual item cards
								tr
									td row
									td { row, index }
									td Fallback standard row template (alias for default)
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { CAPIFlatServerDataProvider } from '@katlux/providers'
import { EDataFilterOperator, type IDataFilter, type TDataRow, type IKDatatableAction } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
	pageSize: 10,
})
dataProvider.setAPIUrl('/api/exampleDataList')

const search = ref('')

watch(search, () => {
	const nameFilter = {
		operator: EDataFilterOperator.In,
		field: {name: search.value},
		active: search.value.length > 0,
	}
	const emailFilter = {
		operator: EDataFilterOperator.In,
		field: {email: search.value},
		active: search.value.length > 0
	}

	dataProvider.setFilter({
		operator: EDataFilterOperator.Or,
		field: [nameFilter, emailFilter],
		active: search.value.length > 0
	})
})

const rowActions: IKDatatableAction[] = [
	{
		label: 'Edit',
		icon: 'edit',
		iconOnly: true,
		type: 'primary',
		action: (row: TDataRow) => editRecord(row)
	},
	{
		label: 'Delete',
		icon: 'trash',
		iconOnly: true,
		type: 'danger',
		action: (row: TDataRow) => deleteRecord(row)
	}
]

const bulkActions: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		iconOnly: true,
		type: 'danger',
		action: (selectedRows: TDataRow[]) => console.log('Bulk delete:', selectedRows)
	},
	{
		label: 'Edit Selected',
		icon: 'edit',
		iconOnly: true,
		type: 'primary',
		action: (selectedRows: TDataRow[]) => console.log('Bulk edit:', selectedRows)
	}
]

function editRecord(row: TDataRow){
	console.log('Edit clicked', row)
}
function deleteRecord(row: TDataRow){
	console.log('Delete clicked', row)
}
</script>

<style lang="scss" scoped>
.iterator-card {
	margin-bottom: 10px;
}
.data-id {
	font-family: monospace;
	color: #666;
}
.data-email {
	color: #3b82f6;
}
</style>
