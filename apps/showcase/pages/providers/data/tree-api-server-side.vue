<template lang="pug">
h1 Tree API ServerSide DataProvider
p.api-description The CAPITreeServerDataProvider connects the ServerSide tree logic with the RequestProvider to seamlessly interact with remote server endpoints expecting node expansion queries.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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
				CodeBlock
					pre.
						// --- Client Side (Vue) ---
						import { CAPITreeServerDataProvider } from '@katlux/providers/data'

						const provider = new CAPITreeServerDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000
						})

						await provider.setAPIUrl('/api/v1/taxonomy')

						// Sending data to the server
						await provider.create({ name: 'New SubFolder', parentId: 4 })

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/taxonomy.get.ts
						export default defineEventHandler(async (event) => {
						    const query = getQuery(event)

						    // API ServerSide automatically sends these serialized variables as URL Strings:
						    // Format arriving: ?expandedNodes=[1,4,15]&pageNumber=1&pageSize=10
						    const expandedNodes = query.expandedNodes ? JSON.parse(query.expandedNodes as string) : []
						    const pageNumber = parseInt(query.pageNumber as string) || 1
						    const pageSize = parseInt(query.pageSize as string) || 10

						    // Only fetch root nodes plus nested children matching `expandedNodes` tracking
						    const { rows, count } = await fetchNestedTaxonomy(expandedNodes, pageNumber, pageSize)

						    // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
						    // rows: A flat array representing only root nodes and currently expanded node children.
						    return {
						        rows: rows,
						        rowCount: count
						    }
						})

						// server/api/v1/taxonomy.post.ts
						export default defineEventHandler(async (event) => {
						    // Capturing client `create` payload exactly as constructed
						    const payload = await readBody(event) // Format: { name: 'New SubFolder', parentId: 4 }
						    const result = await insertNestedTaxonomy(payload)
						    // Expected returning structure format: { id: 45, parentId: 4, name: 'New SubFolder' }
						    return result
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties (ITreeDataProviderOptions)
				p.api-description Configuration for server-side hierarchical data management.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td idKey
							td string
							td 'id'
							td The unique identifier field for each node
						tr
							td parentKey
							td string
							td 'parentId'
							td The field used to establish parent-child relationships
						tr
							td expandedByDefault
							td boolean
							td false
							td Whether nodes are expanded by default on the server
						tr
							td paginateBy
							td 'all' | 'root'
							td 'all'
							td Mode for server-side pagination (all visible nodes vs only roots)
						tr
							td pageSize
							td number
							td 10
							td Items per page (sent to API)
						tr
							td currentPage
							td number
							td 1
							td Initial page index (sent to API)
						tr
							td SSR
							td boolean
							td false
							td Enables useAsyncData integration
						tr
							td deduplicate
							td boolean
							td true
							td Prevents duplicate recursive API calls
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description State and methods for controlling server-side tree expansion.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td toggleNode
							td (id: string | number) => void
							td Updates expansion set and triggers a server reload
						tr
							td expand / collapse
							td (id: string | number) => void
							td Explicit control for node expansion state
						tr
							td collapseAll
							td () => void
							td Clears all expanded nodes and reloads roots
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total visible nodes reported by the server result
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Current slice of already-processed hierarchical records
						tr
							td setAPIUrl
							td (url: string) => Promise&lt;void&gt;
							td Sets URL and initializes server-side pagination handler
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Re-runs the request with current expandedNodes set
						tr
							td create / update / delete
							td (item: any) => Promise&lt;void&gt;
							td API mutations that correctly invalidate tree caches
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
