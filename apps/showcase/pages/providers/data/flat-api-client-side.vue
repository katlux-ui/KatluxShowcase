<template lang="pug">
h1 Flat API ClientSide DataProvider
p.api-description The CAPIFlatClientDataProvider extends the standard ClientSide provider to interact directly with internal or external APIs via the RequestProvider to manage flat data structures.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Flat API ClientSide Details
					p This provider manages data fetching, caching strategies, and deduplication for API requests, updating the local UI state dynamically.
					p 
						b Extends: 
						NuxtLink(to="/providers/data/flat-client-side") Flat ClientSide DataProvider
						br
						b Uses: 
						NuxtLink(to="/providers/request/request-provider") RequestProvider
			template(#code)
				CodeBlock
					pre.
						// --- Client Side (Vue) ---
						import { CAPIFlatClientDataProvider } from '@katlux/providers'

						const provider = new CAPIFlatClientDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 60000,
						    refreshOnMutation: true
						})

						await provider.setAPIUrl('/api/v1/users') // Automatically fetches all data

						// Performs POST /api/v1/users and refreshes list if refreshOnMutation is true
						await provider.create({ name: 'Jane Doe' })

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/users.get.ts
						export default defineEventHandler(async (event) => {
						    // ClientSide providers fetch the entire dataset directly
						    // Pagination and filtering occurs locally in the browser.
						    const allData = await fetchDatabaseUsers()

						    // Expected structure by the Datatable and Katlux toolkit: { rows: Array&lt;any&gt;, rowCount: number }
						    // rows: Must be a flat array of objects, e.g. [{id: 1, name: 'A'}, {id: 2, name: 'B'}]
						    return {
						        rows: allData,
						        rowCount: allData.length
						    }
						})

						// server/api/v1/users.post.ts
						export default defineEventHandler(async (event) => {
						    // Data arrives exactly as sent by the client `provider.create({ name: 'Jane Doe' })`
						    const body = await readBody(event) // Format: { name: 'Jane Doe' }

						    const newUser = await insertDatabaseUser(body)

						    // Returning the inserted object integrates it back into the local cached DataProvider structure
						    // Expected returned format: { id: 1, name: 'Jane Doe' }
						    return newUser
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
					| )
				p.api-description Configuration options passed when initializing the API provider.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td pageSize
							td number
							td 10
							td Number of items to display per page
						tr
							td currentPage
							td number
							td 1
							td Initial page to display
						tr
							td filter
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
							td null
							td Initial filter configuration
						tr
							td sortList
							td
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []
							td []
							td Initial sorting configuration
						tr
							td SSR
							td boolean
							td false
							td Indicates if Server Side Rendering requests are executed
						tr
							td cacheStrategy
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td null
							td Defines the caching behavior for the RequestProvider integration
						tr
							td cacheLifetime
							td number
							td 0
							td Cache TTL in milliseconds
						tr
							td deduplicate
							td boolean
							td true
							td Whether to deduplicate identical concurrent requests
						tr
							td refreshOnMutation
							td boolean
							td false
							td Re-fetches the entire list globally via API if create/update/delete are successfully resolved
						tr
							td filterDebounce
							td number
							td 0
							td Debounce delay in milliseconds before re-filtering
						tr
							td sortDebounce
							td number
							td 0
							td Debounce delay in milliseconds before re-sorting
						tr
							td batchSize
							td number | false
							td false
							td Chunk size for sequential batch ingestion. When configured, queries Batch 1 immediately using server pagination and streams subsequent batches in the background.
						tr
							td batchLoad
							td 'initially' | 'onDemand'
							td 'initially'
							td Loading strategy for batches ('initially' streams automatically, 'onDemand' defers until accessed).
						tr
							td onBatchLoaded
							td
								| (event: 
								NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
								| ) =&gt; void
							td undefined
							td Callback invoked each time a background batch arrives and is merged into memory.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Provides full control over data fetching, pagination, and state.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td pageSize
							td Ref&lt;number&gt;
							td Current items per page (writable)
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Current active page (writable)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total number of items after filtering
						tr
							td rowMap
							td readonly TRow[]
							td Internal reference map array containing the active filtered & sorted rows for O(1) page slicing
						tr
							td loading
							td Ref&lt;boolean&gt;
							td Reactive loading state
						tr
							td isBatchLoading
							td boolean
							td Indicates whether background batch streaming is actively running
						tr
							td batchProgress
							td
								NuxtLink(to="/providers/types/IBatchProgress") IBatchProgress
								|  | undefined
							td Telemetry progress tracking loaded rows, total rows, and percentage
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Array of items for the currently active page
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td The endpoint used by RequestProvider
						tr
							td setAPIUrl
							td (url: string) => Promise&lt;void&gt;
							td Sets the URL and immediately fetches data
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-fetches data from source. Cache will only be overridden if hardRefresh is true. Cancels active batch generation.
						tr
							td batchUpdates
							td &lt;R&gt;(fn: () => R) => R
							td Groups multiple mutations or state modifications so notify() fires once upon completion
						tr
							td updateMap
							td () => void
							td Explicitly rebuilds the internal reference map array after in-place record mutations
						tr
							td setFilter
							td
								| (filter: 
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								|  | null, immediate?: boolean) => void
							td Updates the active filter and resets pagination (pass immediate=true to bypass debounce)
						tr
							td setSortList
							td
								| (sort: 
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| [], immediate?: boolean) => void
							td Updates the active sorting and resets pagination (pass immediate=true to bypass debounce)
						tr
							td create / update
							td (item: TRow) => Promise&lt;void&gt;
							td Performs API mutations (POST/PUT)
						tr
							td delete
							td (items: TRow[]) => Promise&lt;void&gt;
							td Performs API deletion (DELETE)
		p.api-description
			b Note: 
			| Unlike server-side providers, client-side API providers do not use a 
			NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
			| . The entire dataset is loaded once into the client browser via the API endpoint, and pagination/filtering/sorting are managed locally.
		KPanel
			template(#header) Expected Row Structure
			p.api-description Each row returned by the API must be a plain object with a unique identifier field (default: #[code id]). The full dataset is fetched once and managed locally — filtering and sorting happen on the client.
			CodeBlock(lang="typescript")
				pre.
					// Server response shape (fetched once at setAPIUrl)
					{
					    rowCount: 42,
					    rows: [
					        { id: 1, name: 'Alice', role: 'Admin' },
					        { id: 2, name: 'Bob',   role: 'User'  }
					    ]
					}
			p.api-description The #[code id] field name is configurable via the #[code idKey] constructor option.
		KPanel
			template(#header) Protected Extension Hooks (Subclassing)
			p.api-description
				strong Advanced / Internal Subclassing API: 
				| The following #[code protected] methods on #[code CAPIFlatClientDataProvider] are extension hooks for custom subclasses, not standard public API.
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
							code protected _assignAllData
						td
							code _assignAllData(data: TRow[], preserveDecryptedCache?: boolean): void
						td Updates #[code allData] and resets internal row ID and sparse-buffer trackers (#[code _knownIds], #[code _loadedRowCount]).
					tr
						td
							code protected _extractRowId / _resetIndexTrackers
						td
							code _extractRowId(row: any) / _resetIndexTrackers(rows?: TRow[])
						td Extracts row identifier using #[code idKey] and rebuilds sparse-buffer and known-ID trackers.
					tr
						td
							code protected _bumpRequestGeneration
						td
							code _bumpRequestGeneration(nextUrl?: string): number
						td Increments request/batch generations, aborts any in-flight request, clears stream refresh timers, and updates #[code _activeUrl].
					tr
						td
							code protected _processIncomingRows
						td
							code _processIncomingRows(incomingRows: TRow[], isStale: () => boolean): Promise&lt;TRow[] | null&gt;
						td Encrypts or indexes incoming API rows according to encryption settings; returns #[code null] if the request became stale.
					tr
						td
							code protected _placeBatchRowsAt
						td
							code _placeBatchRowsAt(processed: TRow[], targetIndex: number): void
						td Splices batch rows into #[code allData] at #[code targetIndex], preserving sparse holes and optimistic mutations.
					tr
						td
							code protected _scheduleStreamRefresh / _clearStreamRefreshTimer
						td
							code _scheduleStreamRefresh(reqGen: number): void / _clearStreamRefreshTimer(): void
						td Coalesces background batch streaming page refreshes (16ms timer) and cancels pending timers.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
