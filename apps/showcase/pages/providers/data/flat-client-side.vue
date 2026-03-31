<template lang="pug">
h1 Flat ClientSide DataProvider
p.api-description The CFlatClientDataProvider manages data on the client side, providing reactivity and basic CRUD abstractions for a local, flat array of items.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Flat ClientSide DataProvider Details
			p ClientSide DataProviders do not make API calls on their own. They manage a local array of items and handle client-side sorting, formatting, filtering, and pagination if implemented.
			p 
				b Dependent Providers: 
				| Inherited by 
				NuxtLink(to="/providers/data/flat-api-client-side") Flat API ClientSide DataProvider
	template(#code)
		pre
			code
				| import { CFlatClientDataProvider } from '@katlux/providers/data'
				| import { RequestProvider } from '@katlux/providers/request'
				| 
				| const requestProvider = new RequestProvider()
				| const provider = new CFlatClientDataProvider()
				| 
				| // Manual Data Fetching Integration
				| async function loadData() {
				|     provider.loading.value = true
				|     try {
				|         // RequestProvider handles caching and deduping automatically
				|         const result = await requestProvider.registerRequest('/api/my-data')
				|         // Expected HTTP JSON response format arriving: Array of objects
				|         // Example: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]
				|         provider.setData(result)
				|     } finally {
				|         provider.loading.value = false
				|     }
				| }
				| 
				| await loadData()
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the provider.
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
							td sortList / filter
							td 
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort[]
								|  / 
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
							td Defines the initial default sorting and filtering configurations applied locally
						tr
							td keyField
							td string
							td Defaults to 'id'. Tracks individual item modification reactivity updates.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Commmon properties & methods from ADataProvider
				table.api-table
					thead
						tr
							th Property / Method
							th Type
							th Description
					tbody
						tr
							td loading
							td Ref&lt;boolean&gt;
							td Indicates if a data operation is currently active
						tr
							td allData
							td Ref&lt;any[]&gt;
							td Contains the internal reactive state of rows
						tr
							td SSR
							td Ref&lt;boolean&gt;
							td Determines if Server Side Rendering handling is active
						tr
							td getItems
							td () =&gt; Array&lt;any&gt;
							td Returns the flat array items for rendering
						tr
							td setData
							td (data: any[]) =&gt; void
							td Replaces the local array of items
						tr
							td refreshData
							td (options?) =&gt; Promise&lt;void&gt;
							td Virtual method to refresh data
						tr
							td create / update / delete
							td (item: any) =&gt; Promise&lt;void&gt;
							td Virtual methods for CRUD operations
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
