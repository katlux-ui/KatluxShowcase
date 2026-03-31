<template lang="pug">
h1 Tree API ServerSide DataProvider
p.api-description The CAPITreeServerDataProvider connects the ServerSide tree logic with the RequestProvider to seamlessly interact with remote server endpoints expecting node expansion queries.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Tree API ServerSide Details
			p Designed to power TreeViews and hierarchical structures by automatically pushing route queries to backend API structures.
			p 
				b Extends: 
				NuxtLink(to="/providers/data/tree-server-side") Tree ServerSide DataProvider
				br
				b Uses: 
				NuxtLink(to="/providers/request/request-provider") RequestProvider
	template(#code)
		pre
			code
				| // --- Client Side (Vue) ---
				| import { CAPITreeServerDataProvider } from '@katlux/providers/data'
				| 
				| const provider = new CAPITreeServerDataProvider({
				|     cacheStrategy: 'Memory',
				|     cacheLifetime: 30000
				| })
				| 
				| await provider.setAPIUrl('/api/v1/taxonomy')
				| 
				| // Sending data to the server
				| await provider.create({ name: 'New SubFolder', parentId: 4 })
				| 
				| // --- Server Side (Nuxt Nitro) ---
				| // server/api/v1/taxonomy.get.ts
				| export default defineEventHandler(async (event) => {
				|     const query = getQuery(event)
				|     
				|     // API ServerSide automatically sends these serialized variables as URL Strings:
				|     // Format arriving: ?expandedNodes=[1,4,15]&pageNumber=1&pageSize=10
				|     const expandedNodes = query.expandedNodes ? JSON.parse(query.expandedNodes as string) : []
				|     const pageNumber = parseInt(query.pageNumber as string) || 1
				|     const pageSize = parseInt(query.pageSize as string) || 10
				|     
				|     // Only fetch root nodes plus nested children matching `expandedNodes` tracking
				|     const { rows, count } = await fetchNestedTaxonomy(expandedNodes, pageNumber, pageSize)
				|     
				|     // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
				|     // rows: A flat array representing only root nodes and currently expanded node children.
				|     return {
				|         rows: rows,
				|         rowCount: count
				|     }
				| })
				| 
				| // server/api/v1/taxonomy.post.ts
				| export default defineEventHandler(async (event) => {
				|     // Capturing client `create` payload exactly as constructed
				|     const payload = await readBody(event) // Format: { name: 'New SubFolder', parentId: 4 }
				|     const result = await insertNestedTaxonomy(payload)
				|     // Expected returning structure format: { id: 45, parentId: 4, name: 'New SubFolder' }
				|     return result
				| })
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the API provider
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
				p.api-description Automatically injects query parameters to the RequestProvider for tree expansion
				table.api-table
					thead
						tr
							th Method
							th Description
					tbody
						tr
							td setAPIUrl(url: string)
							td Sets the endpoint and immediately attempts to fetch root nodes
						tr
							td refreshData()
							td Re-fetches the entire tree structure preserving state if possible
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
