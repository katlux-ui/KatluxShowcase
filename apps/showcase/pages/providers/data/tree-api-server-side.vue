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
						import { CAPITreeServerDataProvider } from '@katlux/providers'

						const provider = new CAPITreeServerDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000
						})

						await provider.setAPIUrl('/api/v1/taxonomy')

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/taxonomy.get.ts
						export default defineEventHandler(async (event) => {
						    const query = getQuery(event)

						    // The provider automatically sends these parameters as URL query strings:
						    //   pageNumber       — number string — current page (e.g. "1"), parse with parseInt
						    //   pageSize         — number string — items per page (e.g. "10"), parse with parseInt
						    //   sortList         — IDataSort[] serialized as JSON string — deserialize with JSON.parse
						    //   filter           — IDataFilter serialized as JSON string — deserialize with JSON.parse
						    //   expandedNodes    — (string | number)[] serialized as JSON string — deserialize with JSON.parse
						    //   parentKey        — string — field name for parent reference (e.g. "parentId")
						    //   idKey            — string — field name for unique node ID (e.g. "id")
						    //   paginateBy       — TreePaginationMode string — "all" or "root"
						    //   expandedByDefault — boolean string — "true" or "false", compare with === 'true'
						    const pageNumber        = parseInt(query.pageNumber as string) || 1
						    const pageSize          = parseInt(query.pageSize   as string) || 10
						    const sortList          = query.sortList       ? JSON.parse(query.sortList       as string) : []
						    const filter            = query.filter         ? JSON.parse(query.filter         as string) : null
						    const expandedNodes     = query.expandedNodes  ? JSON.parse(query.expandedNodes  as string) : []
						    const parentKey         = (query.parentKey     as string) ?? 'parentId'
						    const idKey             = (query.idKey         as string) ?? 'id'
						    const paginateBy        = (query.paginateBy    as string) ?? 'all'
						    const expandedByDefault = query.expandedByDefault === 'true'

						    // Apply the parameters to your database / ORM layer
						    const { rows, count } = await fetchNestedTaxonomy(expandedNodes, pageNumber, pageSize)

						    // Return shape must be: { rows: Array&lt;any&gt;, rowCount: number }
						    // rows: flat array of root nodes + children of expanded nodes only
						    return {
						        rows: rows,
						        rowCount: count
						    }
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/ITreeDataProviderOptions") ITreeDataProviderOptions
					| )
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
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TTreePageDataHandler") TTreePageDataHandler
								| ) => void
							td Overrides the default HTTP API fetch handler with custom tree loading logic.
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Re-runs the request with current expandedNodes set
						tr
							td delete
							td (items: TRow[]) => Promise&lt;void&gt;
							td Sends a DELETE request and invalidates the tree cache on success
			KPanel
				template(#header) Expected API Parameters
				p.api-description The provider automatically appends these parameters to every GET request. The first four are shared with flat providers; the remaining five are tree-specific and control server-side hierarchy expansion.
				CodeBlock(lang="typescript")
					pre.
						// Full URL example:
						// GET /api/v1/taxonomy?pageNumber=1&pageSize=10&sortList=[...]&filter={...}&expandedNodes=[1,4]&parentKey=parentId&idKey=id&paginateBy=all&expandedByDefault=false
				table.api-table
					thead
						tr
							th Parameter
							th Type (after parsing)
							th Example value
							th Description
					tbody
						tr
							td pageNumber
							td number
							td 1
							td Current page index, starting at 1. Parse with #[code parseInt].
						tr
							td pageSize
							td number
							td 10
							td Number of records to return for the page. Parse with #[code parseInt].
						tr
							td sortList
							td IDataSort[] (JSON string)
							td [{"field":"name","direction":"asc"}]
							td JSON-serialized sort descriptors. Deserialize with #[code JSON.parse]. Empty array #[code []] when no sort is applied.
						tr
							td filter
							td IDataFilter (JSON string)
							td {"active":true}
							td JSON-serialized filter object. Deserialize with #[code JSON.parse]. #[code null] when no filter is active.
						tr
							td expandedNodes
							td (string | number)[] (JSON string)
							td [1, 4, 15]
							td JSON array of node IDs currently expanded by the user. Use this to fetch and return only root nodes plus children of these IDs.
						tr
							td parentKey
							td string
							td "parentId"
							td The field name used for parent references in the row objects. Configurable via constructor.
						tr
							td idKey
							td string
							td "id"
							td The field name used as the unique node identifier. Configurable via constructor.
						tr
							td paginateBy
							td 'all' | 'root'
							td "all"
							td Pagination mode. #[code 'all'] counts all visible nodes; #[code 'root'] counts only root-level nodes.
						tr
							td expandedByDefault
							td boolean (string)
							td "false"
							td Whether all nodes should be treated as expanded. Compare with #[code === 'true'] after parsing.
				CodeBlock(lang="typescript")
					pre.
						// IDataSort shape
						interface IDataSort {
						    field: string
						    direction: 'asc' | 'desc'
						}

						// IDataFilter shape
						interface IDataFilter {
						    field?: string | IDataFilter | IDataFilter[]
						    operator?: string
						    value?: unknown
						}
				KPanel
					template(#header) Expected Row Structure
				p.api-description Each row returned by the API must be a plain, flat object. Tree hierarchy is built from two fields: a unique node identifier and a parent reference. Root nodes must have #[code null] (or an absent value) for their parent field.
				CodeBlock(lang="typescript")
					pre.
						// Flat array returned by the server — hierarchy is derived from id/parentId
						{
						    rowCount: 5,
						    rows: [
						        { id: 1, parentId: null, name: 'Root Category' },
						        { id: 2, parentId: 1,    name: 'Sub Category A' },
						        { id: 3, parentId: 1,    name: 'Sub Category B' },
						        { id: 4, parentId: 2,    name: 'Leaf Node' },
						        { id: 5, parentId: null, name: 'Another Root' }
						    ]
						}
				p.api-description The #[code id] and #[code parentId] field names are configurable via the #[code idKey] and #[code parentKey] constructor options.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
