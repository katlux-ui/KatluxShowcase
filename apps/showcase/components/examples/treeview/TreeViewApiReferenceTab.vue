<template lang="pug">
KGrid(direction="column")
	KPanel
		template(#header) Attributes
		p.api-description Configure the KTreeView component using these attributes.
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
					td Required. Manages nested tree logic and pagination
				tr
					td columns
					td 
						NuxtLink(to="/components/interfaces/ITreeViewColumn") ITreeViewColumn[]
					td -
					td Required. The column definitions for the grid
				tr
					td treeColumnIndex
					td number
					td 0
					td Which column should render the arrow expansion icons
				tr
					td idKey
					td string
					td 'id'
					td Object property containing the unique row ID
				tr
					td parentKey
					td string
					td 'parentId'
					td Object property indicating the parent row ID
				tr
					td rowActions
					td 
						NuxtLink(to="/components/interfaces/IKDatatableAction") IKDatatableAction[]
					td []
					td Action buttons aligned at the end of each row
				tr
					td bulkActions
					td 
						NuxtLink(to="/providers/interfaces/IKDatatableAction") IKDatatableAction[]
					td []
					td Appears when checkboxes select multiple rows
				tr
					td expandedByDefault
					td boolean
					td false
					td Whether nodes start off expanded
				tr
					td expandedNodes (v-model:expandedNodes)
					td (string | number)[] | Set&lt;string | number&gt;
					td []
					td Array or Set of expanded node IDs with two-way binding
				tr
					td selectedRows
					td any[]
					td []
					td Currently selected rows (supports v-model:selectedRows)
				tr
					td selectAll
					td boolean
					td false
					td Select-all toggle state (supports v-model:selectAll)
				tr
					td headerSlots
					td Record&lt;string, any&gt;
					td null
					td Manual mapping of header slots (internal/advanced)
				tr
					td cellSlots
					td Record&lt;string, any&gt;
					td {}
					td Manual mapping of cell slots (internal/advanced)
				tr
					td filter (v-model:filter)
					td 
						NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter | null
					td undefined
					td Active filter definition forwarded to datatable and bulk actions with two-way sync
				tr
					td virtualScroll
					td boolean
					td false
					td Enable virtual windowing to project massive hierarchies efficiently
				tr
					td itemHeight
					td number
					td 40
					td Row height in pixels for virtual projection calculations
				tr
					td viewportHeight
					td number
					td 500
					td Height of the virtual tree scrollable viewport in pixels
				tr
					td buffer
					td number
					td 5
					td Extra off-screen tree rows rendered above and below viewport
	KPanel
		template(#header) Events
		p.api-description Listen to component selection and toggle state changes.
		table.api-table
			thead
				tr
					th Name
					th Description
			tbody
				tr
					td @update:selectedRows
					td Triggered when the selection of tree rows changes (Array&lt;any&gt;)
				tr
					td @update:selectAll
					td Triggered when the "Select All" toggle state changes (boolean)
				tr
					td @update:expandedNodes
					td Triggered when node expansion changes (for v-model:expandedNodes)
				tr
					td @update:filter
					td Triggered when filter changes (IDataFilter | null)
				tr
					td @node-toggle
					td Triggered when a node is expanded or collapsed (nodeId: string | number)
	KPanel
		template(#header) Slots
		p.api-description Customize individual columns and headers.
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
		template(#header) [Interface] ITreeViewColumn
		table.api-table
			thead
				tr
					th Property
					th Type
					th Description
			tbody
				tr
					td field
					td string
					td The data property to display in this column
				tr
					td header
					td string
					td The label shown in the header row
				tr
					td width
					td string
					td CSS width for the column (e.g. '100px', '20%')
				tr
					td component
					td string
					td Optional Vue component name for custom rendering
				tr
					td componentProps
					td any
					td Optional props passed to the custom component
</template>

