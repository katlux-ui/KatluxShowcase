<template lang="pug">
h1 Tree API ClientSide DataProvider
p.api-description The CAPITreeClientDataProvider extends the standard Tree ClientSide provider to interact directly with internal or external APIs via the RequestProvider to manage hierarchical data structures.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Tree API ClientSide Details
			p This provider manages data fetching, caching strategies, and deduplication for API requests, automatically updating the local UI hierarchical state.
			p 
				b Extends: 
				NuxtLink(to="/providers/data/tree-client-side") Tree ClientSide DataProvider
				br
				b Uses: 
				NuxtLink(to="/providers/request/request-provider") RequestProvider
	template(#code)
		pre
			code
				| // --- Client Side (Vue) ---
				| import { CAPITreeClientDataProvider } from '@katlux/providers/data'
				| 
				| const provider = new CAPITreeClientDataProvider({
				|     cacheStrategy: 'Memory',
				|     cacheLifetime: 60000
				| })
				| 
				| await provider.setAPIUrl('/api/v1/categories') // Automatically fetches all nodes
				| 
				| // --- Server Side (Nuxt Nitro) ---
				| // server/api/v1/categories.get.ts
				| export default defineEventHandler(async (event) => {
				|     // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
				|     // rows: Must be a flat array of dataset nodes possessing unique `id` and valid `parentId` mapping identifiers
				|     return {
				|         rows: allData,
				|         rowCount: allData.length
				|     }
				| })
				| 
				| // server/api/v1/categories.post.ts
				| export default defineEventHandler(async (event) => {
				|     // Data arrives exactly as sent by the client `provider.create({ name: 'New Node', parentId: 1 })`
				|     const body = await readBody(event) // Expected Format: { name: 'New Node', parentId: 1 }
				|     
				|     const newNode = await insertDatabaseTaxonomy(body)
				|     
				|     // Returning the inserted object integrates it back into the local cached hierarchy automatically by `parentId`
				|     // Expected returned format: { id: 25, parentId: 1, name: 'New Node' }
				|     return newNode
				| })
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the API provider
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td SSR
							td boolean
							td Indicates if Server Side Rendering requests are executed
						tr
							td cacheStrategy / cacheLifetime
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
								|  / number
							td Defines the caching behavior for the RequestProvider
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
				p.api-description Provides extended capabilities over CTreeClientDataProvider
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td The endpoint used by RequestProvider
						tr
							td setAPIUrl
							td (url: string) =&gt; Promise&lt;void&gt;
							td Sets the URL and immediately fetches data, populating hierarchical allData
						tr
							td refreshData
							td () =&gt; Promise&lt;void&gt;
							td Fetches data via RequestProvider, respecting SSR and deduplication
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
