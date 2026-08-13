<template lang="pug">
h1 IDataResult Interface
p.api-description The shape every data provider expects your API or data handler to return. It carries the current page slice alongside the total record count needed for pagination.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Return this structure from your server API or 
					p
						b TPageDataHandler
						|  / 
						b TTreePageDataHandler
						|  implementation.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { IDataResult } from '@katlux/providers'

						// Server API (Nuxt Nitro)
						export default defineEventHandler(async (event): Promise&lt;IDataResult&gt; => {
						    const { rows, count } = await db.users.paginate({ page: 1, size: 10 })

						    return {
						        rowCount: count,   // total records in DB (for pagination maths)
						        rows: rows         // only the current page slice
						    }
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description Both fields are required. The provider uses #[code rowCount] to compute the total number of pages, and #[code rows] to populate the component.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Required
							th Description
					tbody
						tr
							td rowCount
							td number
							td ✓
							td Total number of records matching the current filter — across all pages, not just the current one. Used to calculate page count.
						tr
							td rows
							td
								NuxtLink(to="/providers/types/TDataRow") TDataRow
								| []
							td ✓
							td Array of plain objects for the current page. Each object must contain at least the key referenced by #[code idKey] (default: #[code id]).
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
