<template lang="pug">
h1 BulkActions
p.api-description Use the #[code KBulkActions] component to provide operations on multiple selected rows. It automatically switches between inline action buttons (for 3 or fewer actions) and a dropdown selection menu when more than 3 actions are configured.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Inline Bulk Actions" subtitle="3 or fewer actions render as direct buttons with icons and tooltips")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					.controls
						KButton(
							size="small"
							@click="toggleSelection"
						) {{ selectedRows.length > 0 ? 'Clear Selection' : 'Select 3 Items' }}
						span.status-text Currently Selected: {{ selectedRows.length }} / 5 items
					KBulkActions(
						:bulkActions="inlineActions"
						:selectedRows="selectedRows"
						:selectAll="selectAll"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						const inlineActions = [
						  { label: 'Export', icon: 'download', type: 'primary', action: (rows) => alert(`Exporting ${rows.length}`) },
						  { label: 'Archive', icon: 'folder', type: 'warning', action: (rows) => alert(`Archiving ${rows.length}`) },
						  { label: 'Delete', icon: 'trash', type: 'danger', action: (rows) => alert(`Deleting ${rows.length}`) }
						]

						KBulkActions(
						  :bulkActions="inlineActions"
						  :selectedRows="selectedRows"
						  :selectAll="selectAll"
						)

		ShowcaseViewer(title="Menu Bulk Actions" subtitle="More than 3 actions automatically adapt into a combobox dropdown selector")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					KBulkActions(
						:bulkActions="menuActions"
						:selectedRows="selectedRows"
						:selectAll="selectAll"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						// With >3 actions, KBulkActions automatically renders a KCombobox selector
						KBulkActions(
						  :bulkActions="multipleActions"
						  :selectedRows="selectedRows"
						  :selectAll="selectAll"
						)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the #[code KBulkActions] component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td bulkActions
							td #[code IKDatatableAction[]]
							td #[strong Required]
							td Array of action definitions with label, action callback, optional icon, and visibility predicate.
						tr
							td selectedRows
							td #[code any[]]
							td #[strong Required]
							td Array of currently selected items to apply actions to.
						tr
							td selectAll
							td #[code boolean]
							td #[code false]
							td Global selection state (e.g. when all items across all pages are selected).
						tr
							td filter
							td #[code IDataFilter | null]
							td #[code undefined]
							td Active filter definition context passed down to action callbacks when selectAll is true.
						tr
							td idKey
							td #[code string]
							td #[code 'id']
							td Unique identifier field name used to extract #[code selectedRowKeys] and #[code unselectedRowKeys] and match excluded rows.
						tr
							td datasetRows
							td #[code TDataRow[]]
							td #[code undefined]
							td Optional in-memory filtered dataset rows used to resolve applicable items and keys when #[code selectAll] is true with an empty #[code selectedRows] array.

			KPanel
				template(#header) Action Definition (IKDatatableAction)
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td label
							td #[code string]
							td Display name of the action button or dropdown option.
						tr
							td action
							td #[code (rows: TBulkActionsPayload, selectAll: boolean, filter?: IDataFilter | null) => void]
							td Callback function executed when the action is triggered. Receives applicable rows (resolved from #[code datasetRows] minus #[code unselectedRows] when #[code selectAll] is true and rows are in memory, or #[code []] for unloaded server datasets), global #[code selectAll] flag, and active #[code filter] context, with #[code isAllSelected], #[code selectedRows], #[code selectedRowKeys], #[code unselectedRows], #[code unselectedRowKeys], and #[code filter] properties attached (importable via #[code @katlux/toolkit/types]).
						tr
							td icon
							td #[code string]
							td Optional icon name displayed on the action button.
						tr
							td iconOnly
							td #[code boolean]
							td When true, renders icon-only button with a tooltip.
						tr
							td type
							td #[code string]
							td Semantic button type: 'default', 'primary', 'success', 'warning', 'danger', 'info'.
						tr
							td visible
							td #[code (rowOrRows: any, selectAll?: boolean) => boolean]
							td Optional predicate. Supports per-row `(row) => boolean` (filters selected rows when accessing row fields) or bulk `(rows, selectAll) => boolean` / array-only checks (`rows.length > 1`, `Array.isArray(rows)`), detected automatically at runtime without extra action props.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import type { IKDatatableAction } from '@katlux/providers'

const items = [
	{ id: 1, name: 'Report Q1.pdf', status: 'ready' },
	{ id: 2, name: 'Invoice #401.pdf', status: 'ready' },
	{ id: 3, name: 'Customer List.csv', status: 'pending' },
	{ id: 4, name: 'Analytics.xlsx', status: 'ready' },
	{ id: 5, name: 'Backup.zip', status: 'locked' }
]

const selectedRows = ref<typeof items>([items[0], items[1]])
const selectAll = ref(false)

function toggleSelection() {
	if (selectedRows.value.length > 0) {
		selectedRows.value = []
	} else {
		selectedRows.value = [items[0], items[1], items[2]]
	}
}

const inlineActions: IKDatatableAction[] = [
	{
		label: 'Download',
		icon: 'download',
		type: 'primary',
		action: (rows: typeof items) => alert(`Downloading ${rows.length} file(s)`)
	},
	{
		label: 'Archive',
		icon: 'folder',
		type: 'warning',
		action: (rows: typeof items) => alert(`Archiving ${rows.length} file(s)`)
	},
	{
		label: 'Delete',
		icon: 'trash',
		type: 'danger',
		action: (rows: typeof items) => alert(`Deleting ${rows.length} file(s)`)
	}
]

const menuActions: IKDatatableAction[] = [
	...inlineActions,
	{
		label: 'Mark as Reviewed',
		icon: 'check',
		type: 'success',
		action: (rows: typeof items) => alert(`Marked ${rows.length} file(s) as reviewed`)
	},
	{
		label: 'Send by Email',
		icon: 'mail',
		type: 'info',
		action: (rows: typeof items) => alert(`Sending ${rows.length} file(s) by email`)
	}
]
</script>

<style lang="scss" scoped>
.controls {
	display: flex;
	gap: 12px;
	align-items: center;

	.status-text {
		color: var(--font-color-secondary);
		font-size: 14px;
	}
}
</style>
