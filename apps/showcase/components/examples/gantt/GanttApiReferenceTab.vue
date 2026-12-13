<template lang="pug">
KGrid(direction="column")
	KPanel
		template(#header) Attributes
		p.api-description Configure the KGantt component using these attributes.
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
					td any
					td -
					td Required. Tree data provider supplying the resource and task data
				tr
					td columns
					td 
						NuxtLink(to="/components/interfaces/ITreeViewColumn") ITreeViewColumn[]
					td -
					td Required. Column configuration for the left-side resource tree. Specify 'width' (e.g. '260px') to preserve stable column widths across timeline zoom operations.
				tr
					td treeColumnIndex
					td number
					td 0
					td Which column should handle the expansion indicator
				tr
					td mode
					td 'date' | 'numeric'
					td 'date'
					td Determines if the timeline is date-based or raw numeric-based
				tr
					td startingPoint
					td Date | string | number
					td null
					td The active starting view of the timeline (supports v-model:startingPoint)
				tr
					td endingPoint
					td Date | string | number
					td null
					td The active ending view of the timeline (supports v-model:endingPoint)
				tr
					td startDate
					td Date | string | number
					td (auto)
					td The absolute start limit of the timeline
				tr
					td endDate
					td Date | string | number
					td (auto)
					td The absolute end limit of the timeline
				tr
					td editable
					td boolean
					td false
					td Enables dragging and resizing tasks
				tr
					td snapTo
					td string
					td 'day'
					td Grid snapping interval (e.g., '15m', 'hour', 'day')
				tr
					td resourceTypeField
					td string
					td 'type'
					td Resource property used for task placement constraints
				tr
					td taskTypeField
					td string
					td 'type'
					td Task property used for type constraints
				tr
					td taskMapping
					td 
						NuxtLink(to="/components/interfaces/IGanttTaskMapping") IGanttTaskMapping
					td (default)
					td Override property fields (startDate, endDate, title, color, appearance)
				tr
					td rowActions
					td 
						NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
					td []
					td Per-resource row action buttons
				tr
					td bulkActions
					td 
						NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
					td []
					td Global bulk actions for selected resource rows
				tr
					td filter (v-model:filter)
					td 
						NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter | null
					td undefined
					td Active filter object forwarded down through KTreeView to KDatatable
				tr
					td virtualScroll
					td boolean
					td false
					td Enables DOM virtualization for high-density datasets with thousands of resource rows
				tr
					td itemHeight
					td number
					td 40
					td Fixed height of each resource row in pixels
				tr
					td viewportHeight
					td number
					td 500
					td Viewport container height in pixels
				tr
					td buffer
					td number
					td 5
					td Number of off-screen buffer rows rendered above and below the visible viewport
	KPanel
		template(#header) Slots
		p.api-description Customize task bars and timeline headers.
		table.api-table
			thead
				tr
					th Name
					th Description
			tbody
				tr
					td task
					td Custom render for task bars (Props: task, resource)
				tr
					td timeline-header
					td Custom render for the timeline ruler/header
				tr
					td cell-[fieldName]
					td Inherited from TreeView. Custom render for resource columns
				tr
					td header-[fieldName]
					td Inherited from TreeView. Custom render for resource headers
	KPanel
		template(#header) Events
		p.api-description Interactivity and data update hooks.
		table.api-table
			thead
				tr
					th Name
					th Payload
					th Description
			tbody
				tr
					td @update:startingPoint
					td Date | string | number
					td Triggered when timeline visibility starting point changes
				tr
					td @update:endingPoint
					td Date | string | number
					td Triggered when timeline visibility ending point changes
				tr
					td @update:task
					td { task, sourceRow, targetRow }
					td Triggered after a task finishes dragging or resizing
				tr
					td @update:selectedRows
					td any[]
					td Triggered when resource selection changes
				tr
					td @update:selectAll
					td boolean
					td Triggered when 'select all' is toggled
				tr
					td @update:filter
					td IDataFilter | null
					td Triggered when filter changes
</template>

