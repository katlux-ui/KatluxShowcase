<template lang="pug">
h1 Flat ServerSide DataProvider
p.api-description The CFlatServerDataProvider manages server-side structured flat data operations with pagination, sorting, and filtering configurations in mind.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Flat ServerSide DataProvider Details
			p ServerSide DataProviders format requests expected by a backend infrastructure where fetching, pagination, and sorting logic are all handled server-side for massive datasets.
			p 
				b Dependent Providers: 
				| Inherited by 
				NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
	template(#code)
		pre
			code
				| import { CFlatServerDataProvider } from '@katlux/providers/data'
				| import { RequestProvider } from '@katlux/providers/request'
				| 
				| const requestProvider = new RequestProvider()
				| 
				| // Extend to build custom Server APIs
				| class CustomServerProvider extends CFlatServerDataProvider {
				|     async refreshData() {
				|         this.loading.value = true
				|         try {
				|             // Construct strict URL queries from internal state
				|             // Outgoing format constructed: ?pageNumber=1&pageSize=10&sortList=[...]
				|             const query = new URLSearchParams({
				|                 pageNumber: String(this.page.value),
				|                 pageSize: String(this.pageSize.value),
				|                 sortList: JSON.stringify(this.sortList.value)
				|             })
				|             
				|             const result = await requestProvider.registerRequest(`/api/my-data?${query}`)
				|             
				|             // Reconcile response correctly
				|             // Expected HTTP JSON response format arriving: { rows: Array&lt;any&gt;, rowCount: number }
				|             this.setData(result.rows)
				|             this.totalRecords.value = result.rowCount
				|         } finally {
				|             this.loading.value = false
				|         }
				|     }
				| }
				| 
				| const provider = new CustomServerProvider()
				| await provider.refreshData()
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed upon initialization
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
							td Indicates if Server Side Rendering requests are executed
						tr
							td pageSize
							td number
							td Sets the default number of items tracked internally per request block
						tr
							td urlPageParam
							td string
							td Names the query url binding parameter tracking pagination logic (defaults to 'page')
						tr
							td deduplicate
							td boolean
							td Flags RequestProvider to consolidate rapid duplicate queries implicitly
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Common methods expected by Datatables using server-side processing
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
							td page / pageSize
							td Ref&lt;number&gt;
							td Current pagination settings
						tr
							td totalRecords
							td Ref&lt;number&gt;
							td Total records reported by the server
						tr
							td refreshData
							td () =&gt; Promise&lt;void&gt;
							td Virtual method to trigger server re-fetch
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
