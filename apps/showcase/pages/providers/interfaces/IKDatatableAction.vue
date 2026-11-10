<template lang="pug">
h1 IKDatatableAction Interface
p.api-description Defines a single row-level action button displayed inside a KDatatable. Pass an array of these to the datatable's #[code :actions] prop to add contextual controls such as Edit, Delete, or View to each row.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Define an actions array and bind it to a #[code KDatatable] component.
			template(#code)
				CodeBlock(lang="vue")
					pre(v-pre).
						&lt;template lang="pug"&gt;
						KDatatable(
						    :dataProvider="provider"
						    :columns="columns"
						    :actions="tableActions"
						)
						&lt;/template&gt;

						&lt;script lang="ts" setup&gt;
						import type { IKDatatableAction } from '@katlux/providers'

						const tableActions: IKDatatableAction[] = [
						    {
						        label: 'Edit',
						        action: (row) => {
						            router.push(`/users/${row.id}/edit`)
						        }
						    },
						    {
						        label: 'Delete',
						        action: async (row) => {
						            await provider.delete([row])
						        }
						    },
						    {
						        label: 'View Details',
						        action: (row) => {
						            selectedUser.value = row
						            modalOpen.value = true
						        }
						    }
						]
						&lt;/script&gt;
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Required
							th Description
					tbody
						tr
							td label
							td string
							td ✓
							td The button label displayed in the action column or bulk actions menu.
						tr
							td action
							td (rows: TRow | TRow[], selectAll?: boolean) => void
							td ✓
							td Callback invoked when the action button is clicked.
						tr
							td icon
							td string
							td
							td Optional name of the icon (e.g., 'edit', 'trash', 'settings') to display inside the button.
						tr
							td iconOnly
							td boolean
							td
							td When true, renders a square icon-only button without text padding.
						tr
							td type
							td 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
							td
							td Optional visual color variant for the action button.
						tr
							td visible
							td (rowOrSelectedRows: TRow | TRow[], selectAll?: boolean) => boolean
							td
							td Optional visibility callback. Row Action: `(row) => boolean`. Bulk Action: `(selectedRows, selectAll) => boolean`.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
