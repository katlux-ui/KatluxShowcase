<template lang="pug">
h1 ADataProvider Abstract Class
p.api-description The #[code ADataProvider] is the foundational abstract class that powers structured data views in the Katlux ecosystem. It is specifically designed for complex UI components that require pagination, filtering, and sorting, rather than for arbitrary application state. It is extended by specialized Flat Providers (for tabular data) and Tree Providers (for hierarchical tree data).

h2 Flat Data Providers
p.api-description Manage standard flat arrays of data. Ideal for datatables, lists, and standard grids.
ul
	li
		NuxtLink(to="/providers/data/flat-client-side") Flat ClientSide DataProvider
		|  &mdash; Manages a local, in-memory array of flat data. Handles pagination, filtering, and sorting entirely on the client side.
	li
		NuxtLink(to="/providers/data/flat-server-side") Flat ServerSide DataProvider
		|  &mdash; Delegates data fetching to a custom handler function. Useful when fetching logic is non-standard.
	li
		NuxtLink(to="/providers/data/flat-api-client-side") Flat API ClientSide DataProvider
		|  &mdash; Connects to an API to fetch data but manages the dataset locally on the client.
	li
		NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
		|  &mdash; Automatically pushes pagination, sorting, and filtering state to your backend API as query parameters.

h2 Tree Data Providers
p.api-description Manage hierarchical data. Ideal for tree views, nested lists, and category structures.
ul
	li
		NuxtLink(to="/providers/data/tree-client-side") Tree ClientSide DataProvider
		|  &mdash; Manages a local, in-memory array of nested data, building the tree locally.
	li
		NuxtLink(to="/providers/data/tree-server-side") Tree ServerSide DataProvider
		|  &mdash; Delegates hierarchical data fetching to a custom handler function.
	li
		NuxtLink(to="/providers/data/tree-api-client-side") Tree API ClientSide DataProvider
		|  &mdash; Fetches tree data from an API, then manages the hierarchical structure and node expansion locally.
	li
		NuxtLink(to="/providers/data/tree-api-server-side") Tree API ServerSide DataProvider
		|  &mdash; Automatically syncs expanded nodes, pagination, and tree traversal with your backend API.

h2 High-Performance Architecture
p.api-description Modern Katlux data providers feature built-in optimizations for responsive UIs and large datasets:
ul
	li
		strong Reference Map Array (#[code rowMap]): 
		| Client providers maintain a reference map array holding the current active filtered and sorted row references. When navigating pages via #[code setCurrentPage()], the provider slices this pre-computed array in #[code O(1)] time without re-running sorting or filtering.
	li
		strong Debounced Searching & Sorting: 
		| Configure #[code filterDebounce] and #[code sortDebounce] in #[code IDataProviderOptions] to prevent excessive re-computations during rapid user keystrokes.
	li
		strong Progressive Batch Ingestion: 
		| Client providers support #[code batchSize: number] to render Batch 1 immediately with zero initial latency, then sequentially stream remaining batches in the background while updating #[code isBatchLoading] and #[code batchProgress].
	li
		strong Batched Notifications (#[code batchUpdates]): 
		| Use #[code provider.batchUpdates(() =&gt; { ... })] to execute multiple state changes or mutations atomically, guaranteeing that #[code notify()] and observer listeners fire exactly once upon completion rather than on every intermediate state change.

h2 Base Architecture &amp; Related Interfaces
p.api-description Katlux base abstractions working in unison:
ul
	li
		NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
		|  &mdash; Unified configuration options for all data providers, including batching and debounce flags.
	li
		NuxtLink(to="/providers/types/IBatchProgress") IBatchProgress
		|  &mdash; Telemetry progress interface tracking background batch ingestion percentage and row counts.
	li
		NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
		|  &mdash; Telemetry event emitted whenever a sequential background batch is received.
	li
		NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
		|  &mdash; Foundational abstract class for client and server cache providers.
	li
		NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
		|  &mdash; Foundational abstract class for cryptographic payload encryption providers.
	li
		NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
		|  &mdash; Built-in hardware-accelerated AES-256-GCM cipher provider.
	li
		NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
		|  &mdash; Configuration schema for end-to-end payload encryption on data providers.
	li
		NuxtLink(to="/providers/request/request-provider") RequestProvider
		|  &mdash; Underlying HTTP engine powering API data providers.

h2 Protected Extension Hooks (Subclassing)
p.api-description
	strong Advanced / Internal Subclassing API: 
	| The following #[code protected] methods are intended strictly for custom subclasses extending #[code ADataProvider], #[code AEncryptedClientProvider], or server providers, not as standard public consumer API.
table.api-table
	thead
		tr
			th Method
			th Signature
			th Description
	tbody
		tr
			td
				code protected onFilterUpdated
			td
				code onFilterUpdated(): void
			td Lifecycle hook invoked whenever #[code filter] or #[code locale] changes. Subclasses override this to mark filter/sort caches dirty or invalidate unpaginated caches.
		tr
			td
				code protected onSortUpdated
			td
				code onSortUpdated(): void
			td Lifecycle hook invoked whenever #[code sortList] or #[code locale] changes. Subclasses override this to mark sort caches dirty or invalidate unpaginated caches.
		tr
			td
				code protected mergeUniqueRows
			td
				code mergeUniqueRows(existing: TRow[], incoming: TRow[]): TRow[]
			td Merges incoming rows onto existing rows during accumulation (#[code loadMore]), deduplicating by #[code idKey] (or JSON fallback).
		tr
			td
				code protected applyAccumulatedPageData
			td
				code applyAccumulatedPageData(merged: TRow[], targetPage: number): void
			td Updates #[code pageData] and #[code _loadedThroughPage] during an accumulation session without mutating #[code currentPage].
		tr
			td
				code protected _querySignature
			td
				code _querySignature(): string
			td Returns a deterministic signature string of #[code filter], #[code sortList], and #[code pageSize] for cache and stale-response validation.
		tr
			td
				code protected _guardEncryptedSorting
			td
				code _guardEncryptedSorting(sortList: IDataSort[]): void
			td Emits a warning if sorting is requested on an encrypted field without shadow range buckets or #[code decryptedCache].
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass">
h2
	margin-top: 2rem
	margin-bottom: 1rem
ul
	margin-left: 1.5rem
	li
		margin-bottom: 0.5rem
</style>
