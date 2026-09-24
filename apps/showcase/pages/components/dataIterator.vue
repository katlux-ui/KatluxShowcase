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

		ShowcaseViewer(title="Virtual Scrolling Data Iterator (5,000 Cards)")
			template(#showcase)
				p.description Demonstrates virtual windowing for custom card templates with 5,000 items, mounting only ~12 cards in the DOM at any time.
				KDataIterator(
					:dataProvider="virtualIteratorProvider"
					:virtualScroll="true"
					:itemHeight="80"
					:viewportHeight="400"
					:buffer="3"
				)
					template(#row="{ row }")
						KPanel.iterator-card
							template(#header) {{ row.name }}
							KGrid(justify="space-between" align="center")
								KGrid(gap="15px")
									span.data-id ID: {{ row.id }}
									span.data-email ✉️ {{ row.email }}
								span.data-role Role: {{ row.role }}
			template(#code)
				CodeBlock
					pre(v-pre).
						const virtualProvider = new CFlatClientDataProvider()
						virtualProvider.setData(fiveThousandItems)

						KDataIterator(
						  :dataProvider="virtualProvider"
						  :virtualScroll="true"
						  :itemHeight="80"
						  :viewportHeight="400"
						  :buffer="3"
						)
						  template(#row="{ row }")
						    .my-card
						      strong {{ row.name }}
						      span {{ row.email }}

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
									td search (v-model:search)
									td string
									td ''
									td Search string with two-way binding
								tr
									td page / currentPage (v-model:page / v-model:currentPage)
									td number
									td 1
									td Current active page with two-way binding
								tr
									td itemsPerPage / pageSize (v-model:itemsPerPage / v-model:pageSize)
									td number
									td 10
									td Number of items to display per page with two-way binding
								tr
									td selectedRows (v-model:selectedRows)
									td any[]
									td []
									td Array of currently selected row items with two-way binding
								tr
									td selectAll (v-model:selectAll)
									td boolean
									td false
									td Header select-all boolean state with two-way binding
								tr
									td loading
									td boolean
									td false
									td Controls the loading layout visibility
								tr
									td visibleFields
									td string[]
									td null
									td Array of field keys to expose to item rendering (null = all fields).
								tr
									td virtualScroll
									td boolean
									td false
									td Enable virtual windowing to render large collections efficiently
								tr
									td itemHeight
									td number
									td 60
									td Height of each item in pixels for virtual calculations
								tr
									td viewportHeight
									td number
									td 500
									td Height of the virtual scroll container in pixels
								tr
									td buffer
									td number
									td 5
									td Extra items rendered before and after the visible viewport
					KPanel
						template(#header) Events
						p.api-description Events emitted by the KDataIterator component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:page / update:currentPage
									td number
									td Emitted when current page changes
								tr
									td update:itemsPerPage / update:pageSize
									td number
									td Emitted when page size changes
								tr
									td update:search
									td string
									td Emitted when search string changes
								tr
									td update:selectedRows
									td any[]
									td Emitted when selected rows change
								tr
									td update:selectAll
									td boolean
									td Emitted when selectAll toggles
								tr
									td page-change
									td number
									td Emitted on page transition
								tr
									td search-change
									td string
									td Emitted when search value changes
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
import { CAPIFlatServerDataProvider, CFlatClientDataProvider } from '@katlux/providers'
import { EDataFilterOperator, type IDataFilter, type TDataRow, type IKDatatableAction } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
	pageSize: 10,
})
dataProvider.setAPIUrl('/api/exampleDataList')

const search = ref('')

// Virtual Data Provider (5,000 items)
const virtualIteratorItems = Array.from({ length: 5000 }, (_, i) => ({
	id: i + 1,
	name: `Member ${i + 1}`,
	email: `member${i + 1}@organization.io`,
	role: i % 2 === 0 ? 'Contributor' : 'Maintainer'
}))
const virtualIteratorProvider = new CFlatClientDataProvider()
virtualIteratorProvider.setData(virtualIteratorItems)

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
	color: var(--font-color-secondary);
}
.data-email {
	color: var(--primary-500);
}
</style>
