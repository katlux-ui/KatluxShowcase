<template lang="pug">
h1 Datatable
p.api-description Use the KDatatable component to display tabulated data from a DataProvider, with support for filtering, sorting, bulk actions, and row actions.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Datatable with client side data provider and name&email filter")
			template(#showcase)
				p.description Demonstrates filtering, row actions, and bulk actions. Providing #[code :bulkActions] automatically renders multi-selection checkboxes on each row and a header select-all checkbox.
				KGrid(direction="column")
					KGrid(align="center")
						KTextbox(v-model="name" placeholder="Name search..." showClear)
						KTextbox(v-model="email" placeholder="Email search..." showClear)
						KCombobox.combobox-filter(:dataProvider="comboboxDataProvider" :labelField="'email'" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
						KButton(@click="clientSideDataProvider.refresh(true)") Hard Refresh (Bust Cache)
						span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
					KDatatable(
						:dataProvider="clientSideDataProvider"
						:visibleFields="visibleFields"
						:rowActions="rowActions"
						:bulkActions="bulkActions"
					)
			template(#code)
				CodeBlock
					pre.
						const provider = new CAPIFlatClientDataProvider({
						  pageSize: 10,
						  cacheStrategy: ECacheStrategy.ServerSession
						})
						provider.setAPIUrl('/api/exampleDataList')

						KDatatable(
						  :dataProvider="provider"
						  :visibleFields="['id', 'name', 'email']"
						  :rowActions="rowActions"
						  :bulkActions="bulkActions"
						)

		ShowcaseViewer(title="Datatable with server side data provider without bulkActions nor rowActions")
			template(#showcase)
				KGrid(direction="column")
					KGrid(align="center")
						KButton(@click="serverSideDataProvider.refresh(true)") Hard Refresh (Bust Cache)
						KButton(@click="serverSideDataProvider.refresh()") Soft Refresh
					ClientOnly
						KDatatable(
							:dataProvider="serverSideDataProvider"
							:visibleFields="visibleFields"
						)
			template(#code)
				CodeBlock
					pre.
						const provider = new CAPIFlatServerDataProvider({
						  pageSize: 10,
						  cacheStrategy: ECacheStrategy.IndexedDB
						})
						provider.setAPIUrl('/api/exampleDataList')

						KDatatable(
						  :dataProvider="provider"
						  :visibleFields="['id', 'name', 'email']"
						)

		ShowcaseViewer(title="Datatable with Custom Cell Slots")
			template(#showcase)
				p.description You can customize individual cells using named slots: #[code #cell-fieldName]
				KDatatable(
					:dataProvider="customSlotsDataProvider"
					:visibleFields="visibleFields"
				)
					template(#cell-id="{ value }")
						span.id-cell \#{{ value }}
					template(#cell-name="{ value }")
						.name-cell
							KIcon(iconname="user" :width="16" :height="16")
							strong {{ value }}
					template(#cell-email="{ value, row }")
						a.email-link(:href="`mailto:${value}`") {{ value }}
			template(#code)
				CodeBlock
					pre(v-pre).
						KDatatable(
						  :dataProvider="provider"
						  :visibleFields="['id', 'name', 'email']"
						)
						  template(#cell-id="{ value }")
						    span.id-cell \#{{ value }}

						  template(#cell-name="{ value }")
						    .name-cell
						      KIcon(iconname="user" :width="16" :height="16")
						      strong {{ value }}

						  template(#cell-email="{ value, row }")
						    a.email-link(:href="`mailto:${value}`") {{ value }}

		ShowcaseViewer(title="Virtual Scrolling & Sticky Headers (10,000 Rows)")
			template(#showcase)
				p.description High-performance virtual scrolling with sticky table header rendering 10,000 items in ~20 visible DOM rows, supporting global dataset selection and bulk actions.
				KGrid(align="center")
					KTextbox(v-model="virtualSearch" placeholder="Filter by Name..." showClear)
					span Total Virtual Records: {{ virtualDatatableRows.length.toLocaleString() }}
				KDatatable(
					:dataProvider="virtualDatatableProvider"
					:visibleFields="['id', 'name', 'email', 'role', 'city']"
					:bulkActions="virtualBulkActions"
					:virtualScroll="true"
					:itemHeight="44"
					:viewportHeight="420"
					:buffer="5"
				)
			template(#code)
				CodeBlock
					pre(v-pre).
						const provider = new CFlatClientDataProvider()
						provider.setData(tenThousandRecords)

						const bulkActions: IKDatatableAction[] = [
						  {
						    label: 'Export Selected',
						    icon: 'download',
						    type: 'primary',
						    action: (selectedRows, selectAll, filter) => {
						      console.log('Export:', selectedRows, selectAll, filter)
						    }
						  },
						  {
						    label: 'Delete Selected',
						    icon: 'trash',
						    type: 'danger',
						    action: (selectedRows, selectAll, filter) => {
						      console.log('Delete:', selectedRows, selectAll, filter)
						    }
						  }
						]

						KDatatable(
						  :dataProvider="provider"
						  :visibleFields="['id', 'name', 'email', 'role', 'city']"
						  :bulkActions="bulkActions"
						  :virtualScroll="true"
						  :itemHeight="44"
						  :viewportHeight="420"
						  :buffer="5"
						)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KDatatable component using these attributes.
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
							td Required. The data provider instance to fetch tabulated data
						tr
							td visibleFields
							td Array&lt;string&gt; | null
							td null
							td Array of field keys to display as columns (e.g. ['id', 'name'])
						tr
							td columnHeaders
							td Record&lt;string, string&gt;
							td {}
							td Maps field keys to human-readable labels for the header row
						tr
							td columnWidths
							td Record&lt;string, string&gt;
							td {}
							td Maps field keys to CSS widths (e.g. { name: '200px' })
						tr
							td rowActions
							td 
								NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
							td []
							td Array of action definitions { label, action(row) } for each row
						tr
							td bulkActions
							td 
								NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
							td []
							td Array of bulk action definitions { label, action(selectedRows, selectAll, filter) }. When provided, multi-selection checkboxes on rows and the header select-all checkbox are automatically enabled.
						tr
							td emptyStateText
							td string
							td 'no result'
							td Text to display when dataset is empty
						tr
							td emptyFilterStateText
							td string
							td 'no result found for filter'
							td Text to display when filtered dataset is empty
						tr
							td currentPage (v-model:currentPage)
							td number
							td undefined
							td Current page number with two-way sync to provider
						tr
							td pageSize (v-model:pageSize)
							td number
							td undefined
							td Page size number with two-way sync to provider
						tr
							td sortList (v-model:sortList)
							td IDataSort[]
							td undefined
							td Active sorting definitions with two-way sync
						tr
							td filter (v-model:filter)
							td IDataFilter | null
							td undefined
							td Active filter object with two-way sync
						tr
							td selectedRows (v-model:selectedRows)
							td any[]
							td undefined
							td Array of currently selected row objects with two-way sync
						tr
							td selectAll (v-model:selectAll)
							td boolean
							td undefined
							td Header select-all boolean state with two-way sync
						tr
							td virtualScroll
							td boolean
							td false
							td Enable virtual windowing to render large datasets with sticky headers
						tr
							td itemHeight
							td number
							td 40
							td Height of each row in pixels for virtualization calculations
						tr
							td viewportHeight
							td number
							td 500
							td Height of the virtual scrollable container in pixels
						tr
							td buffer
							td number
							td 5
							td Number of extra off-screen rows rendered above and below viewport
			KPanel
				template(#header) Slots
				p.api-description Customize the look and feel of headers and cells.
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
				template(#header) Events
				p.api-description Listen to component state changes.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td @update:currentPage
							td Triggered when active page changes (number)
						tr
							td @update:pageSize
							td Triggered when page size changes (number)
						tr
							td @update:sortList
							td Triggered when sort definitions change (IDataSort[])
						tr
							td @update:filter
							td Triggered when filter definition changes (IDataFilter | null)
						tr
							td @update:selectedRows
							td Triggered when the selection of rows changes (Array&lt;any&gt;)
						tr
							td @update:selectAll
							td Triggered when the "Select All" state changes (boolean)
						tr
							td @page-change
							td Triggered on page change (number)
						tr
							td @sort-change
							td Triggered on sort update (IDataSort[])
						tr
							td @filter-change
							td Triggered on filter update (IDataFilter | null)
</template>

<script lang="ts" setup>
	import { ref, computed, watch } from 'vue'
	import { CAPIFlatClientDataProvider } from '@katlux/providers'
	import { CAPIFlatServerDataProvider } from '@katlux/providers'
	import type {
		TDataRow,
		IDataFilter,
		IDataSort,
		IKDatatableAction,
	} from '@katlux/providers'
	import {EDataFilterOperator} from '@katlux/providers'
	import { ECacheStrategy } from '@katlux/providers'

	const name = ref('')
	const email = ref('')
	const selectedItem = ref()

	const visibleFields = ref(['id', 'name', 'email'])

	const rowActions: IKDatatableAction[] = [
		{
			label: 'Edit',
			icon: 'edit',
			type: 'primary',
			iconOnly: true,
			action: (selectedRow: TDataRow) => {
				console.log('edit', selectedRow)
			},
		},
		{
			label: 'Delete',
			icon: 'trash',
			type: 'danger',
			iconOnly: true,
			visible: (row: TDataRow) => row.id % 2 === 0, // Example: Only show for even IDs
			action: (selectedRow: TDataRow) => {
				console.log('delete', selectedRow)
			},
		},
	]

	const bulkActions: IKDatatableAction[] = [
		{
			label: 'Delete Selected',
			icon: 'trash',
			type: 'danger',
			iconOnly: true,
			visible: (row: TDataRow) => row.id % 2 === 0, // Example: Only show/apply for even IDs
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: any) => {
				console.log('delete', selectedRows, selectAll, filter)
			},
		},
		{
			label: 'Edit Selected',
			icon: 'edit',
			type: 'primary',
			iconOnly: true,
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: any) => {
				console.log('edit', selectedRows, selectAll, filter)
			},
		},
		{
			label: 'More Actions',
			icon: 'more-vertical',
			type: 'default',
			iconOnly: true,
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: any) => {
				console.log('more', selectedRows, selectAll, filter)
			},
		},
	]
	const sortList: IDataSort[] = [
		{
			field: 'name',
			direction: 'asc',
		},
		{
			field: 'id',
			direction: 'asc',
		},
	]

	const clientSideDataProvider = new CAPIFlatClientDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.ServerSession,
		cacheLifetime: 60 * 60 * 1000,
		urlPageParam: 'page2',
	})
	clientSideDataProvider.setAPIUrl('/api/exampleDataList')

	const customSlotsDataProvider = new CAPIFlatClientDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.ServerSession,
		cacheLifetime: 60 * 60 * 1000,
		urlPageParam: 'page3',
	})
	customSlotsDataProvider.setAPIUrl('/api/exampleDataList')

	const filteredCount = ref(0)
	const totalCount = ref(0)

	const updateCounts = () => {
		filteredCount.value = (clientSideDataProvider as any).filteredData?.length ?? (clientSideDataProvider as any).filteredData?.value?.length ?? clientSideDataProvider.rowCount ?? 0
		totalCount.value = (clientSideDataProvider as any).allData?.length ?? (clientSideDataProvider as any).allData?.value?.length ?? clientSideDataProvider.rowCount ?? 0
	}

	clientSideDataProvider.subscribe(updateCounts)
	updateCounts()

	watch(
		() => [name.value, email.value, selectedItem.value],
		([nameValue, emailValue, selectedValue]) => {
			const filters: IDataFilter[] = []

			const nameText = String(nameValue || '')
				.trim()
				.toLowerCase()
			const emailText = String(emailValue || '')
				.trim()
				.toLowerCase()

			if (nameText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { name: nameText },
					active: true,
				})
			}

			if (emailText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { email: emailText },
					active: true,
				})
			}

			if (selectedValue) {
				if (Array.isArray(selectedValue) && selectedValue.length > 0) {
					const orFilters: IDataFilter[] = selectedValue
						.filter((it) => it && it.email)
						.map((it) => ({
							operator: EDataFilterOperator.Equal,
							field: { email: it.email },
							active: true,
						}))
					if (orFilters.length > 0) {
						filters.push({
							operator: EDataFilterOperator.Or,
							field: orFilters,
							active: true,
						})
					}
				} else if (
					(selectedValue as { email?: string } | null)?.email
				) {
					filters.push({
						operator: EDataFilterOperator.Equal,
						field: {
							email: (selectedValue as { email: string }).email,
						},
						active: true,
					})
				}
			}

			const filter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: filters,
				active: filters.length > 0,
			}
			clientSideDataProvider.setFilter(filter)
			serverSideDataProvider.setFilter(filter)
		}
	)
	const comboboxDataProvider = new CAPIFlatServerDataProvider({
		SSR: true,
		pageSize: 10,
		sortList: sortList,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: true
	})
	comboboxDataProvider.setAPIUrl('/api/exampleDataList')

	const serverSideDataProvider = new CAPIFlatServerDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: false,
		pageSize: 10,
		urlPageParam: 'page',
	})
	serverSideDataProvider.setAPIUrl('/api/exampleDataList')

	// Virtual Scrolling Setup (10,000 items)
	import { CFlatClientDataProvider } from '@katlux/providers'
	const virtualSearch = ref('')
	const virtualDatatableRows = Array.from({ length: 10000 }, (_, i) => ({
		id: i + 1,
		name: `User ${i + 1}`,
		email: `user${i + 1}@enterprise.org`,
		role: i % 3 === 0 ? 'Admin' : i % 3 === 1 ? 'Editor' : 'Viewer',
		city: ['New York', 'London', 'Tokyo', 'Berlin', 'Paris'][i % 5]
	}))
	const virtualDatatableProvider = new CFlatClientDataProvider()
	virtualDatatableProvider.setData(virtualDatatableRows)

	watch(virtualSearch, (query) => {
		if (query) {
			virtualDatatableProvider.setFilter({
				operator: EDataFilterOperator.In,
				field: { name: query },
				active: true
			})
		} else {
			virtualDatatableProvider.setFilter(null)
		}
	})

	const virtualBulkActions: IKDatatableAction[] = [
		{
			label: 'Export Selected',
			icon: 'download',
			type: 'primary',
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: any) => {
				console.log('Export virtual items:', { selectedRows, selectAll, filter })
			},
		},
		{
			label: 'Delete Selected',
			icon: 'trash',
			type: 'danger',
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: any) => {
				console.log('Delete virtual items:', { selectedRows, selectAll, filter })
			},
		},
	]

	void visibleFields.value
	void filteredCount.value
	void totalCount.value
	void selectedItem.value
	void comboboxDataProvider
</script>

<style lang="scss" scoped>
	.combobox-filter {
		width: 500px;
		max-width: 100%;
	}
	.description {
		margin-bottom: 12px;
		color: var(--font-color-secondary);
		code {
			background: var(--neutral-200);
			color: var(--font-color-primary);
			padding: 2px 6px;
			border-radius: 4px;
			font-family: monospace;
		}
	}
	.id-cell {
		color: var(--font-color-secondary);
		font-family: monospace;
		background: var(--neutral-200);
		padding: 2px 8px;
		border-radius: 4px;
	}
	.name-cell {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.email-link {
		color: #007bff;
		text-decoration: none;
		&:hover {
			text-decoration: underline;
		}
	}
</style>
