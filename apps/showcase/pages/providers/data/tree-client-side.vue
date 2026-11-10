<template lang="pug">
h1 Tree ClientSide DataProvider
p.api-description The CTreeClientDataProvider manages hierarchical data on the client side, providing reactivity and basic CRUD abstractions for nested node structures.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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
				CodeBlock
					pre.
						import { CTreeClientDataProvider } from '@katlux/providers'
						import { RequestProvider } from '@katlux/providers'

						const requestProvider = new RequestProvider()
						const provider = new CTreeClientDataProvider()

						// Manual Data Fetching Integration
						async function loadTreeData() {
						    provider.loading.value = true
						    try {
						        // RequestProvider handles caching and deduping automatically
						        const result = await requestProvider.registerRequest('/api/taxonomy')
						        // Expected HTTP JSON response format arriving: Array of node objects
						        // Example: [{ id: 1, name: 'Root', parentId: null }, { id: 2, name: 'Leaf', parentId: 1 }]
						        provider.setData(result)
						    } finally {
						        provider.loading.value = false
						    }
						}

						await loadTreeData()
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/ITreeDataProviderOptions") ITreeDataProviderOptions
					| )
				p.api-description Configuration for local hierarchical data management.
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
							td Controls useAsyncData integration
						tr
							td encryption
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td undefined
							td Optional AES-GCM encryption configuration. Encrypts node fields eagerly on setData() while keeping structural keys (id, parentId) in plaintext. Supports tree hierarchy filtering via decryptedCache or searchIndex.
						tr
							td batchSize
							td number | false
							td false
							td Progressive batch ingestion size. Ingests hierarchical tree nodes in chunks while yielding to the event loop.
						tr
							td batchLoad
							td 'initially' | 'onDemand'
							td 'initially'
							td Batch loading strategy ('initially' streams automatically, 'onDemand' defers until accessed).
						tr
							td onBatchLoaded
							td
								| (event: 
								NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
								| ) =&gt; void
							td undefined
							td Telemetry callback fired each time a hierarchical batch is processed.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Control methods for local hierarchy and state.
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
							td Reactive set containing the IDs of expanded nodes
						tr
							td toggleNode
							td (id: string | number) => void
							td Expands or collapses a specific node locally
						tr
							td expandAll / collapseAll
							td () => void
							td Bulk controls for all parent nodes in the local dataset
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total visible nodes (after filtering and expansion rules)
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Currently visible slice of the hierarchy for the active page (lazily decrypted into plaintext)
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-applies internal data mechanisms
						tr
							td setData
							td (data: TRow[]) => Promise&lt;void&gt; | void
							td Ingests tree nodes. When encryption is enabled, encrypts sensitive fields eagerly and stores ciphertext in allData.
						tr
							td setDataChunked
							td (data: TRow[], options?: ISetDataChunkedOptions) => Promise&lt;void&gt;
							td Ingests large tree datasets in chunks, yielding between batches to prevent main-thread freezing.
						tr
							td setEncryption
							td (encryption?: IProviderEncryptionOptions) => void
							td Updates or rotates the encryption configuration at runtime.
						tr
							td isBatchLoading
							td boolean
							td Indicates whether progressive batch ingestion is currently active
						tr
							td batchProgress
							td
								NuxtLink(to="/providers/types/IBatchProgress") IBatchProgress
								|  | undefined
							td Real-time progress telemetry ({ loaded, total, percent })
						tr
							td clearEncryption
							td () => void
							td Clears encryption and zeroes cached cipher keys.
						tr
							td batchUpdates
							td &lt;R&gt;(fn: () => R) => R
							td Batches multiple node updates or expansions so notify() fires once
						tr
							td getNode / getChildren
							td
								| (id: string | number) => 
								NuxtLink(to="/providers/types/ITreeNode") ITreeNode
							td Helper methods to traverse the processed hierarchy
		p.api-description
			b Note: 
			| Unlike server-side tree providers, client-side tree providers do not use a 
			NuxtLink(to="/providers/types/TTreePageDataHandler") TTreePageDataHandler
			| . Tree rebuilding, expansion, sorting, and pagination are performed entirely in-memory on the client on the data array passed to #[code setData()].
		KPanel
				template(#header) Expected Row Structure
				p.api-description Each row passed to #[code setData()] must be a plain, flat object. The provider builds the tree hierarchy locally from #[code id] and #[code parentId] fields. Root nodes must have #[code null] (or an absent value) for their parent field.
				CodeBlock(lang="typescript")
					pre.
						// Load a flat array — the tree is built automatically
						provider.setData([
						    { id: 1, parentId: null, name: 'Root Category' },
						    { id: 2, parentId: 1,    name: 'Sub Category A' },
						    { id: 3, parentId: 1,    name: 'Sub Category B' },
						    { id: 4, parentId: 2,    name: 'Leaf Node' }
						])
				p.api-description The #[code id] and #[code parentId] field names are configurable via the #[code idKey] and #[code parentKey] constructor options.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
