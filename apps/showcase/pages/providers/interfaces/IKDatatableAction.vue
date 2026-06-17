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
							td The button label displayed in the action column for each row.
						tr
							td action
							td (row: any) => void
							td ✓
							td Callback invoked when the action button is clicked. Receives the full row object.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
