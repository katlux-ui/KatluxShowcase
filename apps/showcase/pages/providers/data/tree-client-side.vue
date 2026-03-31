<template lang="pug">
h1 Tree ClientSide DataProvider
p.api-description The CTreeClientDataProvider manages hierarchical data on the client side, providing reactivity and basic CRUD abstractions for nested node structures.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Tree ClientSide DataProvider Details
			p ClientSide Tree DataProviders manage a local array of hierarchical items, supporting nested formatting and node tracking.
			p 
				b Dependent Providers: 
				| Inherited by 
				NuxtLink(to="/providers/data/tree-api-client-side") Tree API ClientSide DataProvider
	template(#code)
		pre
			code
				| import { CTreeClientDataProvider } from '@katlux/providers/data'
				| import { RequestProvider } from '@katlux/providers/request'
				| 
				| const requestProvider = new RequestProvider()
				| const provider = new CTreeClientDataProvider()
				| 
				| // Manual Data Fetching Integration
				| async function loadTreeData() {
				|     provider.loading.value = true
				|     try {
				|         // RequestProvider handles caching and deduping automatically
				|         const result = await requestProvider.registerRequest('/api/taxonomy')
				|         // Expected HTTP JSON response format arriving: Array of node objects
				|         // Example: [{ id: 1, name: 'Root', parentId: null }, { id: 2, name: 'Leaf', parentId: 1 }]
				|         provider.setData(result)
				|     } finally {
				|         provider.loading.value = false
				|     }
				| }
				| 
				| await loadTreeData()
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
							td Indicates if Server Side Rendering requests are executed
						tr
							td idKey
							td string
							td Default: 'id'. The object field tracking node IDs locally 
						tr
							td parentKey
							td string
							td Default: 'parentId'. The object field used for hierarchial placement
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
							td Contains the internal reactive state of the root nodes
						tr
							td setData
							td (data: any[]) =&gt; void
							td Replaces the local array of tree nodes
						tr
							td refreshData
							td (options?) =&gt; Promise&lt;void&gt;
							td Virtual method to refresh data
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
