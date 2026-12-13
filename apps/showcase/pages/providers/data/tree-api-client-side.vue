<template lang="pug">
h1 Tree API ClientSide DataProvider
p.api-description The CAPITreeClientDataProvider extends the standard Tree ClientSide provider to interact directly with internal or external APIs via the RequestProvider to manage hierarchical data structures.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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
				CodeBlock
					pre.
						// --- Client Side (Vue) ---
						import { CAPITreeClientDataProvider } from '@katlux/providers'

						const provider = new CAPITreeClientDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 60000
						})

						await provider.setAPIUrl('/api/v1/categories') // Automatically fetches all nodes

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/categories.get.ts
						export default defineEventHandler(async (event) => {
						    // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
						    // rows: Must be a flat array of dataset nodes possessing unique `id` and valid `parentId` mapping identifiers
						    return {
						        rows: allData,
						        rowCount: allData.length
						    }
						})

						// server/api/v1/categories.post.ts
						export default defineEventHandler(async (event) => {
						    // Data arrives exactly as sent by the client `provider.create({ name: 'New Node', parentId: 1 })`
						    const body = await readBody(event) // Expected Format: { name: 'New Node', parentId: 1 }

						    const newNode = await insertDatabaseTaxonomy(body)

						    // Returning the inserted object integrates it back into the local cached hierarchy automatically by `parentId`
						    // Expected returned format: { id: 25, parentId: 1, name: 'New Node' }
						    return newNode
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/ITreeDataProviderOptions") ITreeDataProviderOptions
					| )
				p.api-description Configuration options for hierarchical API data providers.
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
							td Whether to show all nodes as expanded on initial load
						tr
							td paginateBy
							td
								NuxtLink(to="/providers/types/TreePaginationMode") TreePaginationMode
							td 'all'
							td Determines if pageSize limits total visible nodes or just top-level roots
						tr
							td pageSize
							td number
							td 10
							td Number of visible nodes (or roots) to display per page
						tr
							td currentPage
							td number
							td 1
							td Initial page index
						tr
							td SSR
							td boolean
							td false
							td Enables Server Side Rendering support via useAsyncData
						tr
							td cacheStrategy
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td null
							td Strategy for caching API responses
						tr
							td deduplicate
							td boolean
							td true
							td Prevents duplicate concurrent API requests
						tr
							td batchSize
							td number | false
							td false
							td Sequential batch size for hierarchical ingestion. Batch 1 displays immediately and remaining batches build parent-child relations progressively in background.
						tr
							td batchLoad
							td 'initially' | 'onDemand'
							td 'initially'
							td Batch ingestion loading strategy ('initially' streams automatically, 'onDemand' defers until accessed).
						tr
							td onBatchLoaded
							td
								| (event: 
								NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
								| ) =&gt; void
							td undefined
							td Callback executed each time a hierarchical background batch is ingested.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Control methods for hierarchy and data flow.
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
							td Expands or collapses a specific node locally
						tr
							td expandAll / collapseAll
							td () => void
							td Bulk controls for all parent nodes in the dataset
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total visible nodes (after filtering and expansion rules)
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td The currently visible slice of the hierarchy for the active page
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td Reactive API endpoint
						tr
							td isBatchLoading
							td boolean
							td Indicates whether hierarchical background batch streaming is active
						tr
							td batchProgress
							td
								NuxtLink(to="/providers/types/IBatchProgress") IBatchProgress
								|  | undefined
							td Telemetry progress tracking loaded nodes, total nodes, and completion percentage
						tr
							td setAPIUrl
							td (url: string) => Promise&lt;void&gt;
							td Sets URL and immediately fetches the full dataset or streams batches
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-fetches the dataset from the API. Cache will only be overridden if hardRefresh is true. Cancels active batch streams.
						tr
							td batchUpdates
							td &lt;R&gt;(fn: () => R) => R
							td Batches multiple node updates or expansions so notify() fires once
						tr
							td create / update / delete
							td (item: TRow) => Promise&lt;void&gt;
							td API mutations that maintain hierarchy markers
			p.api-description
				b Note: 
				| Unlike server-side tree providers, client-side API tree providers do not use a 
				NuxtLink(to="/providers/types/TTreePageDataHandler") TTreePageDataHandler
				| . The entire dataset is loaded once from the API URL, and tree rebuilding, expansion, sorting, and pagination are performed entirely in-memory on the client.
			KPanel
				template(#header) Expected Row Structure
				p.api-description The API must return a flat array of plain objects. The provider builds the tree hierarchy on the client using #[code id] and #[code parentId] fields. Root nodes must have #[code null] (or an absent value) for their parent field.
				CodeBlock(lang="typescript")
					pre.
						// Server response shape (fetched once at setAPIUrl)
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
			KPanel
				template(#header) Protected Extension Hooks (Subclassing)
				p.api-description
					strong Advanced / Internal Subclassing API: 
					| The following #[code protected] methods on #[code CAPITreeClientDataProvider] are extension hooks for custom subclasses, not standard public API.
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td
								code protected _getApiUrl
							td
								code _getApiUrl(): string | undefined
							td Returns #[code apiUrl] (or #[code undefined]) for AAD context binding in inherited encryption helpers.
						tr
							td
								code protected _bumpRequestGeneration
							td
								code _bumpRequestGeneration(nextUrl?: string): number
							td Increments request/batch generations, aborts in-flight requests, clears stream timers, and updates #[code _activeUrl].
						tr
							td
								code protected _processIncomingTreeRows
							td
								code _processIncomingTreeRows(incomingRows: TRow[], isStale: () => boolean): Promise&lt;TRow[] | null&gt;
							td Encrypts or indexes incoming tree rows when field encryption is enabled; returns #[code null] if the request became stale.
						tr
							td
								code protected _mergeTreeRows
							td
								code _mergeTreeRows(rows: TRow[]): void
							td Deduplicates incoming tree rows by #[code idKey] and appends them incrementally via #[code _appendUniqueTreeRows].
						tr
							td
								code protected _scheduleStreamRefresh / _clearStreamRefreshTimer
							td
								code _scheduleStreamRefresh(reqGen: number): void / _clearStreamRefreshTimer(): void
							td Coalesces background tree batch streaming page refreshes (16ms timer) and cancels pending timers.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
