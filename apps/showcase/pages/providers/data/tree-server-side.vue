<template lang="pug">
h1 Tree ServerSide DataProvider
p.api-description The CTreeServerDataProvider manages server-side structured hierarchical data operations with node expansion and async loading in mind.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Tree ServerSide DataProvider Details
			p ServerSide Tree DataProviders format requests expected by a backend infrastructure where fetching deeply nested node children is handled incrementally or via async paths.
			p 
				b Dependent Providers: 
				| Inherited by 
				NuxtLink(to="/providers/data/tree-api-server-side") Tree API ServerSide DataProvider
	template(#code)
		pre
			code
				| import { CTreeServerDataProvider } from '@katlux/providers/data'
				| import { RequestProvider } from '@katlux/providers/request'
				| 
				| const requestProvider = new RequestProvider()
				| 
				| // Extend to build custom Server Tree APIs
				| class CustomServerTreeProvider extends CTreeServerDataProvider {
				|     async refreshData() {
				|         this.loading.value = true
				|         try {
				|             // Add taxonomy queries
				|             // Outgoing format constructed: ?sortList=[...]&expandedNodes=[1,5,6]
				|             const query = new URLSearchParams({
				|                 sortList: JSON.stringify(this.sortList.value),
				|                 expandedNodes: JSON.stringify(Array.from(this.expandedNodes.value))
				|             })
				|             
				|             const result = await requestProvider.registerRequest(`/api/taxonomy?${query}`)
				|             
				|             // Reconcile response
				|             // Expected HTTP JSON response format arriving: { rows: Array&lt;any&gt;, rowCount: number }
				|             this.setData(result.rows)
				|             this.totalRecords.value = result.rowCount
				|         } finally {
				|             this.loading.value = false
				|         }
				|     }
				| }
				| 
				| const provider = new CustomServerTreeProvider()
				| await provider.refreshData()
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the provider
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td SSR
							td boolean
							td Indicates if Server Side Rendering execution is active
						tr
							td pageSize
							td number
							td Defaults the pagination sizing requested per fetch. e.g. 10 or 25
						tr
							td deduplicate
							td boolean
							td Groups simultaneous identical request queries avoiding redundant tree hits
						tr
							td paginateBy
							td 
								NuxtLink(to="/providers/types/TreePaginationMode") TreePaginationMode
							td Controls if pagination queries scale against all expanded nodes or strictly roots
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Common methods expected by TreeView components using server-side processing
				table.api-table
					thead
						tr
							th Property / Method
							th Type
							th Description
					tbody
						tr
							td sortField / sortDir
							td Ref&lt;string&gt;
							td The current server-side sort configuration
						tr
							td refreshData
							td () =&gt; Promise&lt;void&gt;
							td Virtual method to trigger tree re-fetch
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
