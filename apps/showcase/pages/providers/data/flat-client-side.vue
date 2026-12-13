<template lang="pug">
h1 Flat ClientSide DataProvider
p.api-description The CFlatClientDataProvider manages data on the client side, providing reactivity and basic CRUD abstractions for a local, flat array of items.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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
				CodeBlock
					pre.
						import { CFlatClientDataProvider } from '@katlux/providers'
						import { RequestProvider } from '@katlux/providers'

						const requestProvider = new RequestProvider()
						const provider = new CFlatClientDataProvider()

						// Manual Data Fetching Integration
						async function loadData() {
						    provider.loading.value = true
						    try {
						        // RequestProvider handles caching and deduping automatically
						        const result = await requestProvider.registerRequest('/api/my-data')
						        // Expected HTTP JSON response format arriving: Array of objects
						        // Example: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]
						        provider.setData(result)
						    } finally {
						        provider.loading.value = false
						    }
						}

						await loadData()
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
					| )
				p.api-description Configuration options passed when initializing the provider.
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
							td Number of items per page for client-side slicing
						tr
							td currentPage
							td number
							td 1
							td Initial page index
						tr
							td filter
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
							td null
							td Local filtering logic configuration
						tr
							td sortList
							td
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []
							td []
							td Local sorting logic configuration
						tr
							td SSR
							td boolean
							td false
							td Controls useAsyncData integration (rarely used for local data)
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
							td encryption
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td undefined
							td Optional AES-GCM encryption configuration. Supports eager field encryption on setData(), lazy page decryption in loadPageData(), in-memory local filtering via decryptedCache, or blind indexing via searchIndex.
						tr
							td batchSize
							td number | false
							td false
							td Progressive batch ingestion size. When set, renders the first slice immediately and ingests remaining slices yielding to the event loop.
						tr
							td batchLoad
							td 'initially' | 'onDemand'
							td 'initially'
							td Loading strategy for batch ingestion.
						tr
							td onBatchLoaded
							td
								| (event: 
								NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
								| ) =&gt; void
							td undefined
							td Callback executed as each sequential batch slice is processed into allData.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Reactive state and methods for local data management.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td allData
							td Ref&lt;any[]&gt;
							td The complete, unfiltered dataset (always retains ciphertext in memory when encryption is enabled)
						tr
							td filteredData
							td Ref&lt;any[]&gt;
							td Data after filters and sorting are applied
						tr
							td rowMap
							td readonly TRow[]
							td Internal reference map array containing the active filtered & sorted rows for O(1) page slicing
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td The final slice of data for the current page (decrypted into plaintext on active page load)
						tr
							td pageSize
							td Ref&lt;number&gt;
							td Reactive page size (updates trigger re-slicing)
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Reactive current page (updates trigger re-slicing)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total items in `filteredData`
						tr
							td isBatchLoading
							td boolean
							td Indicates whether background batch ingestion is currently active
						tr
							td batchProgress
							td
								NuxtLink(to="/providers/types/IBatchProgress") IBatchProgress
								|  | undefined
							td Real-time progress telemetry ({ loaded, total, percent })
						tr
							td setData
							td (data: TDataRow[]) => Promise&lt;void&gt; | void
							td Ingests rows. When batchSize is set, renders Batch 1 immediately and streams remaining slices in background. Eagerly encrypts sensitive fields if encryption is configured.
						tr
							td setDataChunked
							td (data: TDataRow[], options?: ISetDataChunkedOptions) => Promise&lt;void&gt;
							td Ingests large datasets in batches, yielding between chunks to keep the UI thread responsive.
						tr
							td setEncryption
							td (encryption?: IProviderEncryptionOptions) => void
							td Dynamically updates or rotates the active encryption configuration at runtime.
						tr
							td clearEncryption
							td () => void
							td Removes encryption configuration and clears all cached cryptographic keys.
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
							td Updates the active local filter (pass immediate=true to bypass debounce)
						tr
							td setSortList
							td
								| (sort: 
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| [], immediate?: boolean) => void
							td Updates the active local sorting (pass immediate=true to bypass debounce)
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-applies internal data mechanisms
						tr
							td loadPageData
							td () => Promise&lt;void&gt;
							td Applies filtering, sorting, and pagination, lazily decrypting only the visible page slice.

		p.api-description
			b Note: 
			| Unlike server-side providers, client-side providers do not use a 
			NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
			| . All pagination, sorting, and filtering are computed in-memory on the client on the data array passed to #[code setData()].
		KPanel
			template(#header) Expected Row Structure
			p.api-description Each row is a plain object passed directly in the array to #[code setData()]. The only requirement is a unique identifier field (default: #[code id]). Filtering and sorting are performed entirely on the client.
			CodeBlock(lang="typescript")
				pre.
					// Load data array into the provider
					provider.setData([
					    { id: 1, name: 'Alice', role: 'Admin' },
					    { id: 2, name: 'Bob',   role: 'User'  }
					])
			p.api-description The #[code id] field name is configurable via the #[code idKey] constructor option.
		KPanel
			template(#header) Protected Extension Hooks (Subclassing)
			p.api-description
				strong Advanced / Internal Subclassing API: 
				| The following #[code protected] methods on #[code CFlatClientDataProvider] and its base class #[code AEncryptedClientProvider] are extension hooks for custom subclasses, not standard public API.
			table.api-table
				thead
					tr
						th Method
						th Signature
						th Description
				tbody
					tr
						td
							code protected _assignAllData
						td
							code _assignAllData(data: TRow[], preserveDecryptedCache?: boolean): void
						td Replaces #[code _allData], marks filter/sort dirty, and optionally preserves the decrypted row cache.
					tr
						td
							code protected _setDataBatched / _setDataEncrypted
						td
							code _setDataBatched(data: TRow[]) / _setDataEncrypted(data: TRow[])
						td Internal ingestion pipelines for progressive batching and eager field encryption.
					tr
						td
							code protected _evictOldestBatchesIfNeeded
						td
							code _evictOldestBatchesIfNeeded(activeBatch?: number): void
						td Evicts oldest loaded batches when #[code maxCachedBatches] is exceeded, clearing their slots in #[code _allData].
					tr
						td
							code protected _executeLoadPageDataSync / _executeLoadPageData
						td
							code _executeLoadPageDataSync(): void / _executeLoadPageData(): Promise&lt;void&gt;
						td Core synchronous and async/encrypted page-computation pipelines invoked by #[code loadPageData()].
					tr
						td
							code protected _computeFilteredOnly / _buildSortedRowMap
						td
							code _computeFilteredOnly(): void / _buildSortedRowMap(sortKeyMap?): TRow[]
						td Evaluates active filters into #[code filteredData] and builds the sorted #[code _rowMap] reference array.
					tr
						td
							code protected _filterEncryptedRowsStreaming
						td
							code _filterEncryptedRowsStreaming(rows: TRow[], filter: IDataFilter): Promise&lt;TRow[]&gt;
						td Streams encrypted rows in bounded chunks, decrypting cache misses on the fly so large datasets never drop matches.
					tr
						td
							code protected _getEncryptionHost
						td
							code _getEncryptionHost(): IProviderEncryptionHost&lt;TRow&gt;
						td Adapts protected encryption and cache hooks for stateless batch helpers without exposing them publicly.
					tr
						td
							code protected encryptRows / encryptRowsChunked
						td
							code encryptRows(rows: TRow[]) / encryptRowsChunked(rows: TRow[], options?)
						td Inherited from #[code AEncryptedClientProvider]. Encrypts rows and populates #[code _searchIndex] if enabled.
					tr
						td
							code protected _decryptRowsOnDemandInChunks / _buildEncryptedSortKeyMap / _resolveDecryptedRowsForSlice
						td
							code (internal chunked decryption helpers)
						td Inherited from #[code AEncryptedClientProvider]. Bounded chunked decryption for filtering, sorting, and large page slices.
					tr
						td
							code protected _initSearchIndex / _getApiUrl / _containsEncryptedPayload
						td
							code _initSearchIndex(): void / _getApiUrl(): string | undefined / _containsEncryptedPayload(row): boolean
						td Inherited from #[code AEncryptedClientProvider]. Initializes #[code CSearchIndex], resolves AAD URL context, and detects encrypted envelopes.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
