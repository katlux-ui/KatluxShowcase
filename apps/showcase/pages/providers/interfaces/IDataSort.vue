<template lang="pug">
h1 IDataSort Interface
p.api-description Describes a single sort criterion. Data providers accept an array of #[code IDataSort] objects (via #[code setSortList]), allowing multi-column sorting where the order of the array determines sort priority.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					p Pass an array of #[code IDataSort] to #[code setSortList] or use it as the #[code sortList] constructor option.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { IDataSort } from '@katlux/providers'

						// 1. Single column sort — ascending by name
						const sortByName: IDataSort[] = [
						    { field: 'name', direction: 'asc' }
						]

						// 2. Multi-column sort — by department asc, then salary desc
						const multiSort: IDataSort[] = [
						    { field: 'department', direction: 'asc'  },
						    { field: 'salary',     direction: 'desc' }
						]

						// Apply to any provider
						provider.setSortList(sortByName)

						// Pass an empty array to clear all sorting
						provider.setSortList([])

						// On the server (after JSON.parse of URL query param):
						// sortList arrives as: [{"field":"name","direction":"asc"}]
						const sortList: IDataSort[] = query.sortList
						    ? JSON.parse(query.sortList as string)
						    : []
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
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
							td The key name of the field on a 
								NuxtLink(to="/providers/types/TDataRow") TDataRow
								|  object to sort by.
						tr
							td direction
							td 'asc' | 'desc'
							td Sort direction. #[code 'asc'] for ascending (A→Z, 0→9), #[code 'desc'] for descending (Z→A, 9→0).
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
