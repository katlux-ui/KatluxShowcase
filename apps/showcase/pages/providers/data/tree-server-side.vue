<template lang="pug">
h1 Tree ServerSide DataProvider
p.api-description The CTreeServerDataProvider manages server-side structured hierarchical data operations with node expansion and async loading in mind.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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
				CodeBlock
					pre.
						import { CTreeServerDataProvider } from '@katlux/providers'
						import { RequestProvider } from '@katlux/providers'

						const requestProvider = new RequestProvider()

						// Extend to build custom Server Tree APIs
						class CustomServerTreeProvider extends CTreeServerDataProvider {
						    async refresh(hardRefresh: boolean = false) {
						        this.loading.value = true
						        try {
						            // Add taxonomy queries
						            // Outgoing format constructed: ?sortList=[...]&expandedNodes=[1,5,6]
						            const query = new URLSearchParams({
						                sortList: JSON.stringify(this.sortList.value),
						                expandedNodes: JSON.stringify(Array.from(this.expandedNodes.value))
						            })

						            const result = await requestProvider.registerRequest(`/api/taxonomy?${query}`)

						            // Reconcile response
						            // Expected HTTP JSON response format arriving: { rows: Array&lt;any&gt;, rowCount: number }
						            this.setData(result.rows)
						            this.totalRecords.value = result.rowCount
						        } finally {
						            this.loading.value = false
						        }
						    }
						}

						const provider = new CustomServerTreeProvider()
						await provider.refresh(true)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/ITreeDataProviderOptions") ITreeDataProviderOptions
					| )
				p.api-description Configuration for custom server-side hierarchical data management.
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
							td
								NuxtLink(to="/providers/types/TreePaginationMode") TreePaginationMode
							td 'all'
							td Mode for server-side pagination (all visible nodes vs only roots)
						tr
							td pageSize
							td number
							td 10
							td Items per page (reported to handler)
						tr
							td currentPage
							td number
							td 1
							td Initial page index (reported to handler)
						tr
							td SSR
							td boolean
							td false
							td Enables Nuxt #[code useAsyncData] SSR hydration (optional Nuxt server-side feature; default #[code false])
						tr
							td maxCandidateRefillPages
							td number
							td 3
							td Bounded cap on server page fetches per page load or range fill during encrypted candidate verification (hard cap: 20)
						tr
							td candidateRefillConcurrency
							td number
							td 2
							td Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (hard cap: 10; set to 1 for sequential refills)
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Reactive state and methods for server-side tree expansion control.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td expandedNodes
							td Ref&lt;Set&gt;
							td Reactive set of IDs representing the toggled expansion state
						tr
							td toggleNode
							td (id: string | number) => void
							td Toggles expansion state and triggers a server reload
						tr
							td expand / collapse
							td (id: string | number) => void
							td Explicitly adds or removes node from expanded set
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total visible records reported by the server result
						tr
							td loading
							td Ref&lt;boolean&gt;
							td Indicates if a server-side request is pending
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Array of already-processed hierarchical records for current page
						tr
							td unpaginatedData
							td TRow[] | null
							td Cached unpaginated tree rows from fetchAll() for the active query signature (null when invalidated)
						tr
							td allData
							td TRow[]
							td Returns cached unpaginated tree rows when valid for the current query signature, enabling full-dataset consumers such as charts
						tr
							td hasPendingDebounce
							td boolean
							td True while a debounced filter or sort load is still pending
						tr
							td fetchAll
							td (opts?: { disableCache?: boolean; signal?: AbortSignal }) => Promise&lt;TRow[]&gt;
							td Side-channel fetch for the full unpaginated tree dataset (pageSize: 0) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount; notifies subscribers and invalidates cache on refresh(true), filter/sort/expansion changes, and mutations
						tr
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TTreePageDataHandler") TTreePageDataHandler
								| ) => void
							td Sets the core function for custom server-side logic
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Recovers current expansion and pagination state from handler
		KPanel
			template(#header) Expected Row Structure
			p.api-description Your #[code setPageDataHandler] must return a flat array of plain objects. The provider builds the tree on the server side — your handler receives the current #[code expandedNodes] set and returns only the visible nodes (roots + children of expanded nodes).
			CodeBlock(lang="typescript")
				pre.
					// Handler return shape
					// Return only the currently visible nodes, not the full tree
					return {
					    rowCount: 5,             // total visible node count
					    rows: [                  // only roots + expanded children
					        { id: 1, parentId: null, name: 'Root Category' },
					        { id: 2, parentId: 1,    name: 'Sub Category A' },  // visible: id=1 is expanded
					        { id: 5, parentId: null, name: 'Another Root' }
					    ]
					}
			p.api-description The #[code id] and #[code parentId] field names are configurable via the #[code idKey] and #[code parentKey] constructor options.
		KPanel
			template(#header) Protected Extension Hooks (Subclassing)
			p.api-description
				strong Advanced / Internal Subclassing API: 
				| The following #[code protected] methods are intended strictly for subclasses extending #[code CTreeServerDataProvider] (such as #[code CAPITreeServerDataProvider]), not as standard public API.
			table.api-table
				thead
					tr
						th Method
						th Signature
						th Description
				tbody
					tr
						td
							code protected _invalidateUnpaginatedData
						td
							code _invalidateUnpaginatedData(): void
						td Clears cached #[code fetchAll()] unpaginated tree results and increments the internal fetch request ID.
					tr
						td
							code protected _invalidateRangeCache
						td
							code _invalidateRangeCache(): void
						td Clears the side-channel virtual scroll page cache (#[code _rangeCache]), in-flight range promises, and unpaginated cache.
					tr
						td
							code protected _invalidateVerifiedStream
						td
							code _invalidateVerifiedStream(): void
						td Resets the post-verified tree candidate stream used for encrypted server-side filtering.
					tr
						td
							code protected onFilterUpdated / onSortUpdated
						td
							code onFilterUpdated(): void / onSortUpdated(): void
						td Overrides #[code ADataProvider] hooks to automatically invalidate unpaginated tree cache whenever filters or sorts change.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
