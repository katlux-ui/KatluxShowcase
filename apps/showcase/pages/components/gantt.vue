<template lang="pug">
.page-container
	h1 Gantt Chart
	p.api-description Use the KGantt component to visualize tasks and activities against a time or numeric scale.
		
	KTabs
		KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer(title="Gantt Chart with Tree Navigation")
				template(#showcase)
					.controls
						.button-group
							label Mode:
							.combobox-w
								KCombobox(
									:dataProvider="modesProvider"
									labelField="label"
									v-model="selectedMode"
									closeOnSelect
								)
						.button-group
							KButton(@click="ganttRef?.moveTime(mode === 'date' ? -moveAmount * 24 * 60 * 60 * 1000 : -moveAmount)") {{ mode === 'date' ? 'Reverse (2d)' : 'Back (' + moveAmount + ')' }}
							KButton(@click="ganttRef?.moveTime(mode === 'date' ? moveAmount * 24 * 60 * 60 * 1000 : moveAmount)") {{ mode === 'date' ? 'Forward (2d)' : 'Forward (' + moveAmount + ')' }}
						.button-group
							KButton(@click="ganttRef?.zoom(0.1)") Zoom In
							KButton(@click="ganttRef?.zoom(-0.1)") Zoom Out

					KGantt(
						ref="ganttRef"
						:dataProvider="ganttProvider"
						:columns="columns"
						:treeColumnIndex="0"
						v-model:startingPoint="startingPoint"
						v-model:endingPoint="endingPoint"
						:mode="mode"
						editable
						:snapTo="mode === 'date' ? 'hour' : 'none'"
						resourceTypeField="type"
						:rowActions="rowActions"
						:bulkActions="bulkActions"
						@update:task="onUpdateTask"
					)
				template(#code)
					CodeBlock
						pre.
								// 1. Setup Tree Data Provider
								const ganttProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
								ganttProvider.setData([...tasksData])

								// 2. Setup Columns for Resource List
								const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

								// 3. Define Bulk and Row Actions
								const bulkActions = [
								  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
								  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => console.log('Delete:', rows) }
								]

								// 4. Component Usage
								KGantt(
								  :dataProvider="ganttProvider"
								  :columns="columns"
								  v-model:startingPoint="startingPoint"
								  v-model:endingPoint="endingPoint"
								  mode="date"
								  editable
								  snapTo="hour"
								  :bulkActions="bulkActions"
								  :rowActions="rowActions"
								)

			ShowcaseViewer(title="Virtual Scrolling (High-Density 500+ Resources)")
				template(#showcase)
					p.description Renders 500+ nested hierarchical resource rows and thousands of timeline tasks using DOM virtualization, maintaining a lightweight DOM footprint (~15–20 rows mounted at a time).
					.controls
						.button-group
							KButton(@click="virtualGanttRef?.zoom(0.1)") Zoom In
							KButton(@click="virtualGanttRef?.zoom(-0.1)") Zoom Out
						.button-group
							KButton(@click="virtualGanttRef?.moveTime(-2 * 24 * 60 * 60 * 1000)") Reverse (2d)
							KButton(@click="virtualGanttRef?.moveTime(2 * 24 * 60 * 60 * 1000)") Forward (2d)
						.button-group
							KButton(@click="toggleAllVirtualNodes") {{ allVirtualExpanded ? 'Collapse All' : 'Expand All' }}

					KGantt(
						ref="virtualGanttRef"
						:dataProvider="virtualGanttProvider"
						:columns="virtualColumns"
						:treeColumnIndex="0"
						v-model:startingPoint="virtualStartingPoint"
						v-model:endingPoint="virtualEndingPoint"
						mode="date"
						:rowActions="rowActions"
						:bulkActions="virtualBulkActions"
						:virtualScroll="true"
						:itemHeight="40"
						:viewportHeight="450"
						:buffer="5"
					)
				template(#code)
					CodeBlock
						pre.
								// 1. Setup Tree Data Provider with high-density dataset
								const virtualGanttProvider = new CTreeClientDataProvider({
								  idKey: 'id',
								  parentKey: 'parentId',
								  expandedByDefault: true
								})
								virtualGanttProvider.setData(massiveResourceData) // 500+ resources

								// 2. Setup Columns for Resource List
								const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

								// 3. Define Virtual Bulk Actions
								const bulkActions = [
								  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
								  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => console.log('Delete:', rows) }
								]

								// 4. Component Usage with Virtual Scrolling
								KGantt(
								  :dataProvider="virtualGanttProvider"
								  :columns="columns"
								  :treeColumnIndex="0"
								  v-model:startingPoint="startingPoint"
								  v-model:endingPoint="endingPoint"
								  mode="date"
								  :rowActions="rowActions"
								  :bulkActions="bulkActions"
								  :virtualScroll="true"
								  :itemHeight="40"
								  :viewportHeight="450"
								  :buffer="5"
								)

			ShowcaseViewer(title="Zero-Trust Encrypted Gantt Resources & Timeline")
				template(#showcase)
					p.description Demonstrates an interactive Gantt chart schedule where sensitive resource names, departmental designations, and confidential project budgets are stored strictly encrypted with AES-GCM in #[code allData]. As resources and hierarchical projects are expanded and rendered, the tree data provider lazily decrypts the resource rows on demand. The #[code KGantt] component remains completely encryption-agnostic.
					KGrid(direction="column" gap="16px")
						DemoCryptoNotice
						.encryption-status-card
							.status-header
								KIcon(iconname="lock" :width="18" :height="18")
								strong Zero-Trust Gantt Resource Security Console
							.status-badges
								span.badge.badge-encrypted In-Memory Resources: {{ encryptedGanttResources.length }} (Encrypted)
								span.badge.badge-decrypted Visible Rendered Rows: {{ encryptedGanttProvider.allVisibleRows?.length || 0 }} (Decrypted)
								span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
							.inspector-grid
								.inspector-box
									.inspector-title
										span Inactive In-Memory Resource (from #[code allData])
										span.status-tag.tag-encrypted AES-GCM Ciphertext
									pre.inspector-code {{ sampleEncryptedGanttRow }}
								.inspector-box
									.inspector-title
										span Active Visible Resource (Rendered by #[code KGantt])
										span.status-tag.tag-decrypted Decrypted Plaintext
									pre.inspector-code {{ sampleDecryptedGanttRow }}
						KGantt(
							ref="encryptedGanttRef"
							:dataProvider="encryptedGanttProvider"
							:columns="encryptedGanttColumns"
							:treeColumnIndex="0"
							v-model:startingPoint="encryptedGanttStartingPoint"
							v-model:endingPoint="encryptedGanttEndingPoint"
							mode="date"
							resourceTypeField="type"
						)
				template(#code)
					CodeBlock
						pre(v-pre).
							// 1. Initialize hierarchical tree data provider with AES-GCM field encryption
							const ganttProvider = new CTreeClientDataProvider({
							  idKey: 'id',
							  parentKey: 'parentId',
							  expandedByDefault: true,
							  encryption: {
							    enabled: true,
							    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
							    fields: ['resource', 'department', 'budget']
							  }
							})

							// 2. Ingest defense / classified project schedule
							await ganttProvider.setData(classifiedProjectTimeline)

							// 3. KGantt is completely encryption-agnostic
							KGantt(
							  :dataProvider="ganttProvider"
							  :columns="[
							    { field: 'resource', header: 'Classified Resource' },
							    { field: 'department', header: 'Department' },
							    { field: 'budget', header: 'Milestone Budget' }
							  ]"
							  :treeColumnIndex="0"
							  v-model:startingPoint="start"
							  v-model:endingPoint="end"
							  mode="date"
							)

		KTabItem(title="API Reference")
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
									NuxtLink(to="/providers/types/IDataFilter") IDataFilter | null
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

<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue'
import { CTreeClientDataProvider, CFlatClientDataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

// ── Modes Configuration ──────────────────────────────────────────
const modes = [
	{ id: 'date', label: 'Date' },
	{ id: 'numeric', label: 'Numeric' }
]
const modesProvider = new CFlatClientDataProvider()
modesProvider.setData(modes)

const selectedMode = ref(modes[0])
const mode = computed(() => selectedMode.value.id as 'date' | 'numeric')

const ganttRef = ref<any>(null)

// ── Watchers ─────────────────────────────────────────────────────
watch(mode, (newMode) => {
	if (newMode === 'numeric') {
		startingPoint.value = 0
		endingPoint.value = 100
		ganttProvider.setData([...numericMockData])
	} else {
		startingPoint.value = '2026-03-01'
		endingPoint.value = '2026-03-10'
		ganttProvider.setData([...dateMockData])
	}
	expandAll()
})

// ── State ────────────────────────────────────────────────────────
const startingPoint = ref<any>('2026-03-01')
const endingPoint = ref<any>('2026-03-10')

const moveAmount = computed(() => mode.value === 'date' ? 2 : 10)

// ── Mock Data Generation ──────────────────────────────────────────
const generateDateData = () => {
	const base = [
		{ id: 1, resource: 'Engineering Department', parentId: null, tasks: [] },
		{
			id: 100,
			resource: 'Project Alpha',
			parentId: 1,
			type: 'project',
			tasks: [
				{ id: 'p1', title: 'Phase 1: Research', startDate: '2026-03-01', endDate: '2026-03-03', color: '#64748b', type: 'project', appearance: 'filled' },
				{ id: 'p2', title: 'Phase 2: Planning', startDate: '2026-03-04', endDate: '2026-03-06', color: '#94a3b8', type: 'project', appearance: 'bordered' },
				{ id: 'p3', title: 'Phase 3: Execution', startDate: '2026-03-07', endDate: '2026-03-10', color: '#cbd5e1', type: 'project', appearance: 'dashed' },
			]
		},
		{
			id: 11,
			resource: 'Alice (Frontend)',
			parentId: 100,
			type: 'frontend',
			tasks: [
				{ id: 't3', title: 'Initial Design', startDate: '2026-02-20', endDate: '2026-02-28', color: '#3b82f6', appearance: 'shaded' },
				{ id: 't3-2', title: 'Implementation', startDate: '2026-03-01', endDate: '2026-03-10', color: '#60a5fa', appearance: 'filled' },
				{ id: 't3-3', title: 'Production Fixes', startDate: '2026-03-12', endDate: '2026-03-20', color: '#10b981', appearance: 'bordered' }
			]
		},
		{
			id: 12,
			resource: 'Bob (Backend)',
			parentId: 100,
			type: 'backend',
			tasks: [
				{ id: 't-pre', title: 'Pre-Planning', startDate: '2026-02-15', endDate: '2026-02-28', color: '#64748b', appearance: 'dashed' },
				{ id: 't4', title: 'API Design', startDate: '2026-03-01', endDate: '2026-03-04', color: '#10b981', type: 'backend' },
				{ id: 't4-2', title: 'DB Prototyping', startDate: '2026-03-05', endDate: '2026-03-10', color: '#34d399', type: 'backend' },
				{ id: 't4-v2', title: 'v2 Architecture', startDate: '2026-06-01', endDate: '2026-06-15', color: '#059669', appearance: 'bordered' },
				{ id: 't-post', title: 'Post-Release Fixes', startDate: '2026-03-12', endDate: '2026-03-20', color: '#ef4444', appearance: 'shaded' }
			]
		},
		{
			id: 14,
			resource: 'Quality Assurance',
			parentId: 100,
			tasks: [
				{ id: 'qa-1', title: 'Unit Tests', startDate: '2026-03-15', endDate: '2026-03-25', color: '#8b5cf6', appearance: 'dashed' },
				{ id: 'qa-far', title: 'Annual Audit', startDate: '2026-05-10', endDate: '2026-05-20', color: '#6d28d9', appearance: 'filled' }
			]
		},
		{
			id: 10,
			resource: 'Executive Board',
			parentId: null,
			tasks: [
				{ id: 'exec-jan', title: 'Q1 Review', startDate: '2026-01-10', endDate: '2026-01-20', color: '#000', appearance: 'shaded' },
				{ id: 'exec-dec', title: 'Strategic Planning', startDate: '2026-11-15', endDate: '2026-12-15', color: '#000', appearance: 'bordered' }
			]
		},
		{
			id: 13,
			resource: 'Charlie (DevOps)',
			parentId: 100,
			type: 'devops',
			tasks: [
				{ id: 't13-1', title: 'CI/CD Pipeline', startDate: '2026-03-02', endDate: '2026-03-05', color: '#f59e0b', type: 'devops' },
				{ id: 't13-2', title: 'Cloud Setup', startDate: '2026-03-06', endDate: '2026-03-09', color: '#fbbf24', type: 'devops' },
			]
		},
		{ id: 2, resource: 'Design Department', parentId: null, tasks: [] },
		{
			id: 21,
			resource: 'Dan (UX)',
			parentId: 2,
			type: 'ux',
			tasks: [
				{ id: 't5', title: 'User Research', startDate: '2026-03-01', endDate: '2026-03-04', color: '#ec4899', type: 'ux' },
				{ id: 't5-2', title: 'Wireframes', startDate: '2026-03-05', endDate: '2026-03-10', color: '#f472b6', type: 'ux' },
			]
		},
		{
			id: 22,
			resource: 'Eve (Visual Design)',
			parentId: 2,
			type: 'ui',
			tasks: [
				{ id: 't6', title: 'Style Guide', startDate: '2026-03-01', endDate: '2026-03-06', color: '#8b5cf6', type: 'ui' },
				{ id: 't6-2', title: 'Mockups', startDate: '2026-03-07', endDate: '2026-03-10', color: '#a78bfa', type: 'ui' },
			]
		},
		{ id: 3, resource: 'Marketing Department', parentId: null, tasks: [] },
		{
			id: 31,
			resource: 'Frank (Content)',
			parentId: 3,
			tasks: [
				{ id: 't31-1', title: 'Copywriting', startDate: '2026-03-02', endDate: '2026-03-05', color: '#ef4444', appearance: 'dashed' },
				{ id: 't31-2', title: 'SEO Review', startDate: '2026-03-06', endDate: '2026-03-08', color: '#f87171', appearance: 'shaded' },
			]
		},
		{
			id: 32,
			resource: 'Grace (Social Media)',
			parentId: 3,
			tasks: [
				{ id: 't32-1', title: 'Campaign Setup', startDate: '2026-03-01', endDate: '2026-03-04', color: '#06b6d4' },
				{ id: 't32-2', title: 'Ad Creative', startDate: '2026-03-05', endDate: '2026-03-09', color: '#22d3ee' },
			]
		},
		{
			id: 5,
			resource: 'Project Lifecycle',
			parentId: null,
			tasks: [
				{ id: 'ext-1', title: 'Prep Phase', startDate: '2026-02-15', endDate: '2026-02-28', color: '#64748b', appearance: 'dashed' },
				{ id: 'ext-2', title: 'Active Phase', startDate: '2026-03-01', endDate: '2026-03-10', color: '#3b82f6', appearance: 'filled' },
				{ id: 'ext-3', title: 'Review Phase', startDate: '2026-03-12', endDate: '2026-03-25', color: '#10b981', appearance: 'shaded' },
				{ id: 'ext-4', title: 'Post-Mortem', startDate: '2026-10-01', endDate: '2026-10-15', color: '#64748b', appearance: 'dashed' }
			]
		},
		{
			id: 15,
			resource: 'External Contractors',
			parentId: null,
			tasks: [
				{ id: 'cont-0', title: 'Q1 Review', startDate: '2026-01-15', endDate: '2026-01-25', color: '#f59e0b', appearance: 'dashed' },
				{ id: 'cont-1', title: 'Audit A', startDate: '2026-04-05', endDate: '2026-04-10', color: '#f59e0b', appearance: 'filled' },
				{ id: 'cont-2', title: 'Audit B', startDate: '2026-05-12', endDate: '2026-05-18', color: '#f59e0b', appearance: 'bordered' },
				{ id: 'cont-3', title: 'Final Report', startDate: '2026-06-20', endDate: '2026-06-30', color: '#f59e0b', appearance: 'dashed' },
				{ id: 'cont-sep', title: 'Follow-up', startDate: '2026-09-05', endDate: '2026-09-12', color: '#fbbf24', appearance: 'shaded' }
			]
		},
		{
			id: 16,
			resource: 'Legal & Compliance',
			parentId: null,
			tasks: [
				{ id: 'leg-q1', title: 'Jan Filing', startDate: '2026-01-05', endDate: '2026-01-15', color: '#475569', appearance: 'shaded' },
				{ id: 'leg-q2', title: 'April Filing', startDate: '2026-04-05', endDate: '2026-04-15', color: '#475569', appearance: 'bordered' },
				{ id: 'leg-q3', title: 'July Audit', startDate: '2026-07-10', endDate: '2026-07-25', color: '#475569', appearance: 'filled' },
				{ id: 'leg-q4', title: 'Oct Filing', startDate: '2026-10-05', endDate: '2026-10-15', color: '#475569', appearance: 'dashed' }
			]
		},
		{
			id: 17,
			resource: 'R&D Lab',
			parentId: null,
			tasks: Array.from({ length: 12 }, (_, i) => ({
				id: `rd-${i}`,
				title: `Sprint ${i+1}`,
				startDate: `2026-${String(i+1).padStart(2, '0')}-01`,
				endDate: `2026-${String(i+1).padStart(2, '0')}-05`,
				color: `hsl(${i * 30}, 50%, 45%)`,
				appearance: 'bordered'
			}))
		}
	]

	return base
}

const generateNumericData = () => {
	const base = [
		{ id: 1, resource: 'Assembly Line A', parentId: null, tasks: [] },
		{
			id: 101,
			resource: 'Robot 1 (Welding)',
			parentId: 1,
			tasks: [
				{ id: 'n-pre', title: 'Pre-Weld Prep', startDate: -30, endDate: 5, color: '#64748b', appearance: 'dashed' },
				{ id: 'n1', title: 'Weld Phase 1', startDate: 10, endDate: 25, color: '#10b981', appearance: 'shaded' },
				{ id: 'n2', title: 'Weld Phase 2', startDate: 30, endDate: 55, color: '#6366f1', appearance: 'bordered' },
				{ id: 'n3', title: 'Weld Phase 3', startDate: 60, endDate: 90, color: '#34d399', appearance: 'filled' },
				{ id: 'n-post', title: 'Inspection', startDate: 105, endDate: 130, color: '#f59e0b', appearance: 'shaded' }
			]
		},
		{
			id: 102,
			resource: 'Robot 2 (Painting)',
			parentId: 1,
			tasks: [
				{ id: 'n4', title: 'Surface Prep', startDate: 5, endDate: 15, color: '#f59e0b' },
				{ id: 'n5', title: 'Base Coat', startDate: 20, endDate: 45, color: '#fbbf24' },
				{ id: 'n6', title: 'Clear Coat', startDate: 50, endDate: 80, color: '#fcd34d' },
			]
		},
		{ id: 2, resource: 'Packaging Line B', parentId: null, tasks: [] },
		{
			id: 201,
			resource: 'Labeler X1',
			parentId: 2,
			tasks: [
				{ id: 'n7', title: 'Calibration', startDate: 0, endDate: 20, color: '#ec4899' },
				{ id: 'n8', title: 'Batch Alpha', startDate: 25, endDate: 60, color: '#f472b6' },
			]
		},
		{
			id: 202,
			resource: 'Sealer Y2',
			parentId: 2,
			tasks: [
				{ id: 'n9', title: 'Warm up', startDate: 10, endDate: 30, color: '#8b5cf6' },
				{ id: 'n10', title: 'Sealing OP', startDate: 35, endDate: 75, color: '#a78bfa' },
			]
		},
		{ id: 4, resource: 'Logistics Center', parentId: null, tasks: [] },
		{
			id: 401,
			resource: 'Conveyor 1',
			parentId: 4,
			tasks: [
				{ id: 'n11', title: 'Sort Batch 1', startDate: 5, endDate: 35, color: '#14b8a6' },
				{ id: 'n12', title: 'Sort Batch 2', startDate: 40, endDate: 70, color: '#0694a2' },
			]
		},
		{
			id: 402,
			resource: 'Forklift 3',
			parentId: 4,
			tasks: [
				{ id: 'n13', title: 'Unload A', startDate: 0, endDate: 15, color: '#d946ef' },
				{ id: 'n14', title: 'Unload B', startDate: 20, endDate: 50, color: '#c026d3' },
				{ id: 'n15', title: 'Unload C', startDate: 55, endDate: 85, color: '#a21caf' },
			]
		},
		{
			id: 5,
			resource: 'Manual Line C',
			parentId: null,
			tasks: [
				{ id: 'n-back', title: 'Pre-Shift', startDate: -50, endDate: -10, color: '#64748b', appearance: 'dashed' },
				{ id: 'n-main', title: 'Main Shift', startDate: 10, endDate: 90, color: '#3b82f6', appearance: 'filled' },
				{ id: 'n-over', title: 'Overtime', startDate: 110, endDate: 150, color: '#10b981', appearance: 'shaded' }
			]
		},
		{
			id: 7,
			resource: 'Automated Line D',
			parentId: null,
			tasks: [
				{ id: 'n-far-1', title: 'Future Batch X', startDate: 400, endDate: 450, color: '#f59e0b', appearance: 'filled' },
				{ id: 'n-far-2', title: 'Maintenance Window', startDate: 550, endDate: 650, color: '#ef4444', appearance: 'dashed' }
			]
		},
		{
			id: 8,
			resource: 'Manual Line E',
			parentId: null,
			tasks: [
				{ id: 'n-long', title: 'Annual Campaign', startDate: -200, endDate: 800, color: '#14b8a6', appearance: 'shaded' }
			]
		},
		{
			id: 20,
			resource: 'Assembly Line F',
			parentId: null,
			tasks: [
				{ id: 'nf-pre', title: 'Ancient Log', startDate: -2500, endDate: -2300, color: '#4f46e5', appearance: 'shaded' },
				{ id: 'nf-1', title: 'Legacy Run A', startDate: -1200, endDate: -1100, color: '#6366f1', appearance: 'filled' },
				{ id: 'nf-1b', title: 'Legacy Run B', startDate: -1000, endDate: -900, color: '#818cf8', appearance: 'bordered' },
				{ id: 'nf-2', title: 'Legacy Run C', startDate: -800, endDate: -600, color: '#6366f1', appearance: 'dashed' },
				{ id: 'nf-3', title: 'Legacy Run D', startDate: -400, endDate: -200, color: '#a5b4fc', appearance: 'shaded' }
			]
		},
		{
			id: 21,
			resource: 'Testing Zone G',
			parentId: null,
			tasks: [
				{ id: 'ng-1', title: 'Future Stress 1', startDate: 2000, endDate: 2200, color: '#ec4899', appearance: 'bordered' },
				{ id: 'ng-2', title: 'Future Stress 2', startDate: 3500, endDate: 3800, color: '#ec4899', appearance: 'shaded' }
			]
		},
		{
			id: 22,
			resource: 'Buffer Zone H',
			parentId: null,
			tasks: [
				{ id: 'nh-1', title: 'Eternal Process', startDate: -5000, endDate: 5000, color: '#000', appearance: 'bordered' }
			]
		}
	]

	return base
}

const dateMockData = generateDateData()
const numericMockData = generateNumericData()

// ── Providers ────────────────────────────────────────────────────
const ganttProvider = new CTreeClientDataProvider({ 
	idKey: 'id',
	parentKey: 'parentId',
	pageSize: 10 // Enable pagination
})

const expandAll = () => {
	ganttProvider.expand(1)
	ganttProvider.expand(100)
	ganttProvider.expand(2)
}

onMounted(() => {
	ganttProvider.setData([...dateMockData])
	expandAll()
})

const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

const rowActions = [
	{ label: 'Edit', action: (row: any) => alert('Edit ' + row.resource) },
	{ label: 'Delete', action: (row: any) => alert('Delete ' + row.resource) } // Use simple type instead of danger, as it handles logic
]

const bulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[], selectAll: boolean) => {
			console.log('Export selected resources:', rows, selectAll)
			alert(`Exporting ${rows.length} selected resource(s)`)
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: any[]) => {
			if (!confirm(`Delete ${rows.length} selected resource(s)?`)) return
			const ids = new Set(rows.map(r => r.id ?? r.__treeNode?.id))
			const isDateMode = mode.value === 'date'
			const currentData = isDateMode ? dateMockData : numericMockData
			if (isDateMode) {
				const next = dateMockData.filter(r => !ids.has(r.id))
				dateMockData.length = 0
				dateMockData.push(...next)
				ganttProvider.setData([...dateMockData])
			} else {
				const next = numericMockData.filter(r => !ids.has(r.id))
				numericMockData.length = 0
				numericMockData.push(...next)
				ganttProvider.setData([...numericMockData])
			}
			expandAll()
		}
	}
]

const onUpdateTask = ({ task, sourceRow, targetRow }: any) => {
	const isDateMode = mode.value === 'date'
	const currentData = isDateMode ? dateMockData : numericMockData
	
	const sourceId = sourceRow?.id ?? sourceRow?.__treeNode?.id
	const targetId = targetRow ? (targetRow?.id ?? targetRow?.__treeNode?.id) : sourceId

	const findRow = (id: any) => currentData.find((r: any) => r.id === id)

	const originalSource = findRow(sourceId)
	const originalTarget = targetId !== sourceId ? findRow(targetId) : originalSource

	if (!originalSource) return

	// Typed update helper
	const updateData = (data: any[]) => {
		const src = data.find((r: any) => r.id === sourceId)
		const tgt = targetId !== sourceId ? data.find((r: any) => r.id === targetId) : src
		
		if (!src) return

		// Remove from source
		src.tasks = src.tasks.filter((t: any) => t.id !== task.id)

		// Add/update in target
		const dest = tgt || src
		const existingIdx = dest.tasks.findIndex((t: any) => t.id === task.id)
		if (existingIdx > -1) {
			dest.tasks[existingIdx] = task
		} else {
			dest.tasks.push(task)
		}
	}

	if (isDateMode) {
		updateData(dateMockData)
		ganttProvider.setData([...dateMockData])
	} else {
		updateData(numericMockData)
		ganttProvider.setData([...numericMockData])
	}

	expandAll()
}

// ── Virtual Gantt Dataset (500 Resources) ──────────────────────────
const virtualGanttRef = ref<any>(null)
const virtualStartingPoint = ref<any>('2026-03-01')
const virtualEndingPoint = ref<any>('2026-03-10')
const allVirtualExpanded = ref(true)

const virtualColumns = [
	{ field: 'resource', header: 'Resource', width: '260px' }
]

const generateVirtualGanttData = () => {
	const data: any[] = []
	const departments = ['Engineering', 'Product', 'Operations', 'Quality Assurance', 'Infrastructure', 'Security', 'Design', 'Data Science', 'DevOps', 'Mobile']
	const colors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b']
	const appearances: Array<'filled' | 'bordered' | 'dashed' | 'shaded'> = ['filled', 'bordered', 'dashed', 'shaded']

	let idCounter = 1

	for (let d = 0; d < departments.length; d++) {
		const deptId = idCounter++
		data.push({
			id: deptId,
			parentId: null,
			resource: `${departments[d]} Division`,
			capacity: `${10 + (d % 5) * 5} FTE`,
			tasks: [
				{
					id: `dept-sprint-${deptId}`,
					title: `Sprint ${d + 1} Milestone`,
					startDate: '2026-03-01',
					endDate: '2026-03-15',
					color: colors[d % colors.length],
					appearance: 'shaded'
				}
			]
		})

		// 49 teams/engineers per department = 500 total resources
		for (let r = 1; r <= 49; r++) {
			const resId = idCounter++
			const startDay = 1 + ((r * 3 + d) % 20)
			const duration = 3 + ((r * 2) % 7)
			const endDay = Math.min(30, startDay + duration)
			const pad = (n: number) => String(n).padStart(2, '0')

			data.push({
				id: resId,
				parentId: deptId,
				resource: `${departments[d]} Unit ${r}`,
				capacity: `${1 + (r % 3)} FTE`,
				tasks: [
					{
						id: `task-${resId}-1`,
						title: `Sprint Task ${resId}`,
						startDate: `2026-03-${pad(startDay)}`,
						endDate: `2026-03-${pad(endDay)}`,
						color: colors[(r + d) % colors.length],
						appearance: appearances[r % appearances.length]
					}
				]
			})
		}
	}
	return data
}

const virtualMockData = generateVirtualGanttData()
const virtualGanttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true
})
virtualGanttProvider.setData([...virtualMockData])

const virtualBulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: any[], selectAll: boolean) => {
			console.log('Exporting virtual resources:', rows.length, 'selectAll:', selectAll)
			alert(`Exporting ${rows.length} virtual resource(s)`)
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: any[]) => {
			if (!confirm(`Delete ${rows.length} selected virtual resource(s)?`)) return
			const ids = new Set(rows.map(r => r.id ?? r.__treeNode?.id))
			const next = virtualMockData.filter(r => !ids.has(r.id))
			virtualMockData.length = 0
			virtualMockData.push(...next)
			virtualGanttProvider.setData([...virtualMockData])
		}
	}
]

const toggleAllVirtualNodes = () => {
	if (allVirtualExpanded.value) {
		virtualGanttProvider.collapseAll()
		allVirtualExpanded.value = false
	} else {
		virtualGanttProvider.expandAll()
		allVirtualExpanded.value = true
	}
}

// ── Encrypted Gantt Provider ──────────────────────────────────────────
const encryptedGanttColumns = [
	{ field: 'resource', header: 'Classified Resource' },
	{ field: 'department', header: 'Department' },
	{ field: 'budget', header: 'Milestone Budget' }
]

const encryptedGanttStartingPoint = ref('2026-03-01')
const encryptedGanttEndingPoint = ref('2026-03-15')
const encryptedGanttRef = ref<any>(null)

const encryptedGanttResources = [
	{
		id: 1,
		parentId: null,
		resource: 'Operation Aegis Shield',
		department: 'Defense Command',
		budget: '$15,000,000',
		type: 'project',
		tasks: [
			{ id: 'task-e-1', title: 'Phase 1: Architecture Review', startDate: '2026-03-01', endDate: '2026-03-05', color: '#6366f1', appearance: 'solid' }
		]
	},
	{
		id: 2,
		parentId: 1,
		resource: 'Cryptographic Core Team',
		department: 'Information Assurance',
		budget: '$4,500,000',
		type: 'resource',
		tasks: [
			{ id: 'task-e-2', title: 'AES-GCM Zero-Trust Migration', startDate: '2026-03-04', endDate: '2026-03-10', color: '#10b981', appearance: 'solid' }
		]
	},
	{
		id: 3,
		parentId: 1,
		resource: 'Penetration Testing Taskforce',
		department: 'Red Team Ops',
		budget: '$2,800,000',
		type: 'resource',
		tasks: [
			{ id: 'task-e-3', title: 'Fuzzing & Formal Verification', startDate: '2026-03-08', endDate: '2026-03-14', color: '#f59e0b', appearance: 'striped' }
		]
	},
	{
		id: 4,
		parentId: null,
		resource: 'Project Hyperion Mesh',
		department: 'Advanced Research',
		budget: '$22,000,000',
		type: 'project',
		tasks: [
			{ id: 'task-e-4', title: 'Satellite Comms Handshake', startDate: '2026-03-02', endDate: '2026-03-12', color: '#ec4899', appearance: 'solid' }
		]
	}
]

const encryptedGanttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['resource', 'department', 'budget']
	}
})

const sampleEncryptedGanttRow = ref('Encrypting in-memory resources...')
const sampleDecryptedGanttRow = ref('Decrypting active timeline resources...')

const syncGanttEncryptionInspector = () => {
	const inactive = encryptedGanttProvider.allData?.[1]
	if (inactive) {
		sampleEncryptedGanttRow.value = JSON.stringify({
			id: (inactive as any).id,
			resource: (inactive as any).resource,
			department: (inactive as any).department,
			budget: (inactive as any).budget
		}, null, 2)
	}
	const active = (encryptedGanttProvider as any).allVisibleRows?.[0] || encryptedGanttProvider.pageData?.[0]
	if (active) {
		sampleDecryptedGanttRow.value = JSON.stringify({
			id: (active as any).id,
			resource: (active as any).resource,
			department: (active as any).department,
			budget: (active as any).budget
		}, null, 2)
	}
}

encryptedGanttProvider.subscribe(() => {
	syncGanttEncryptionInspector()
})

onMounted(async () => {
	await encryptedGanttProvider.setData(encryptedGanttResources)
	syncGanttEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.page-container {
	padding: 2rem;
	display: flex;
	flex-direction: column;
	background: var(--background-color-base);
	color: var(--font-color-primary);

	h1 {
		margin-bottom: 2rem;
		font-weight: 700;
		color: var(--font-color-heading);
	}
}

.controls {
	margin-bottom: 1.5rem;
	display: flex;
	gap: 2rem;
	background: var(--neutral-200);
	padding: 1.25rem;
	border-radius: var(--border-radius-md);
	border: 1px solid var(--border-color-light);
	align-items: center;

	.button-group {
		display: flex;
		gap: 0.75rem;
		align-items: center;

		label {
			font-weight: 600;
			font-size: 0.875rem;
			color: var(--font-color-secondary);
			white-space: nowrap;
		}

		.combobox-w {
			width: 12rem;
		}
	}
}

.description {
	margin-bottom: 1rem;
	color: var(--font-color-secondary);
	font-size: 0.875rem;
}

.encryption-status-card {
	background: var(--surface-card, #ffffff);
	border: 1px solid var(--border-color-default, #e2e8f0);
	border-radius: var(--border-radius-lg, 12px);
	padding: 16px 20px;
	margin-bottom: 8px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}
.status-header {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--font-color-primary, #0f172a);
	font-size: 15px;
}
.status-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin: 12px 0 16px;
}
.badge {
	padding: 4px 10px;
	border-radius: 9999px;
	font-size: 12px;
	font-weight: 600;
	&.badge-encrypted {
		background: rgba(239, 68, 68, 0.12);
		color: #dc2626;
		border: 1px solid rgba(239, 68, 68, 0.25);
	}
	&.badge-decrypted {
		background: rgba(16, 185, 129, 0.12);
		color: #059669;
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: #2563eb;
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
}
.inspector-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: 16px;
}
.inspector-box {
	background: #0f172a;
	border: 1px solid #1e293b;
	border-radius: 8px;
	padding: 12px 14px;
}
.inspector-title {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 11px;
	font-weight: 600;
	color: #94a3b8;
	margin-bottom: 8px;
	code {
		background: #1e293b;
		color: #38bdf8;
		padding: 1px 4px;
		border-radius: 4px;
	}
}
.status-tag {
	font-size: 10px;
	font-weight: 700;
	padding: 2px 6px;
	border-radius: 4px;
	text-transform: uppercase;
	letter-spacing: 0.5px;
	&.tag-encrypted {
		background: #7f1d1d;
		color: #fca5a5;
	}
	&.tag-decrypted {
		background: #064e3b;
		color: #6ee7b7;
	}
}
.inspector-code {
	margin: 0;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	font-size: 11px;
	line-height: 1.45;
	background: #090d16 !important;
	color: #f1f5f9 !important;
	border: 1px solid #1e293b;
	border-radius: 6px;
	padding: 10px 12px;
	max-height: 160px;
	overflow-y: auto;
	white-space: pre-wrap;
	word-break: break-all;
}
</style>
