<template lang="pug">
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
					td Current page number with two-way sync to provider in paged mode, or derived virtual window page with scrollToIndex seeking when virtualScroll is true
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
					td number | ((row: TDataRow, index: number) =&gt; number)
					td 40 (default) / 50 (modern)
					td Fixed or per-row dynamic height in pixels for virtualization calculations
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
				tr
					td error
					td Custom error fallback rendered for failed virtual rows or failed dataset loads (Props: error, row, retry)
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
					td @update:unselectedRows
					td Triggered when unselected rows change in dataset select-all mode (Array&lt;any&gt;)
				tr
					td @update:selectAllScope
					td Triggered when select all scope changes ('page' | 'dataset')
</template>

