<template lang="pug">
h1 IDataProviderOptions Interface
p.api-description The constructor options bag shared by all flat data providers. Every property is optional — pass only what you need to override the defaults.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Pass an options object to any flat data provider constructor.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CAPIFlatServerDataProvider } from '@katlux/providers'

						const provider = new CAPIFlatServerDataProvider({
						    pageSize: 25,
						    currentPage: 1,
						    SSR: true,
						    cacheStrategy: 'Memory',
						    cacheLifetime: 60000,    // 1 minute TTL
						    deduplicate: true,
						    refreshOnMutation: true
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td locale
							td string
							td undefined
							td Instance locale (e.g. 'en-US', 'tr-TR'). Precedence: instance locale -> project config (createKatlux() or app.config.ts katluxProviders.locale / setGlobalDataProviderConfig) -> $i18n.locale -> undefined.
						tr
							td filter
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								|  | null
							td null
							td Initial filter applied before the first fetch.
						tr
							td sortList
							td
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []
							td []
							td Initial sort list applied before the first fetch.
						tr
							td pageSize
							td number
							td 10
							td Number of records to request per page.
						tr
							td currentPage
							td number
							td 1
							td Starting page index.
						tr
							td SSR
							td boolean
							td false
							td Enables Nuxt #[code useAsyncData] SSR hydration (optional Nuxt server-side feature; default #[code false]).
						tr
							td cacheStrategy
							td
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
								|  | null
							td null
							td Cache backend to use for API responses via RequestProvider.
						tr
							td cacheLifetime
							td number
							td 0
							td Time-to-live for cached responses in milliseconds.
						tr
							td deduplicate
							td boolean
							td true
							td Prevents duplicate concurrent requests with the same key.
						tr
							td refreshOnMutation
							td boolean
							td true
							td Automatically re-fetches after a #[code delete] call.
						tr
							td maxCandidateRefillPages
							td number
							td 3
							td (Server-side) Bounded maximum of server page fetches per page load or range fill during encrypted candidate verification (hard cap: 20).
						tr
							td candidateRefillConcurrency
							td number
							td 2
							td (Server-side) Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (hard cap: 10; set to 1 for sequential refills).
						tr
							td queryMethod
							td 'GET' | 'POST'
							td undefined
							td (Server-side API) Explicit HTTP method override for query/filter requests. When omitted, encrypted-field filters and sorts default to 'POST' JSON body while non-encrypted queries use 'GET'. Set 'POST' for all queries, or 'GET' to opt out for legacy GET-only servers.
						tr
							td queryUrl
							td string
							td undefined
							td (Server-side API) Optional dedicated endpoint URL used when query requests run via POST JSON body, avoiding collisions with POST create() on apiUrl.
						tr
							td filterTransport
							td 'query' | 'body' | 'auto'
							td undefined
							td (Server-side API) Query/filter transport mode. Default (omitted): POST JSON body whenever an active filter or sort list references encrypted fields, GET otherwise. 'query' forces GET (opt-out for legacy GET-only servers), 'body' always uses POST JSON body, and 'auto' uses POST for encrypted queries or when the resolved GET URL exceeds queryLengthThreshold.
						tr
							td queryLengthThreshold
							td number
							td 2048
							td (Server-side API) URL character-length threshold used for non-encrypted queries when filterTransport is 'auto'.
						tr
							td locale
							td string
							td undefined
							td Instance locale (e.g. 'en-US', 'tr-TR'). Precedence: instance locale -> project config (createKatlux() or app.config.ts katluxProviders.locale / setGlobalDataProviderConfig) -> $i18n.locale -> undefined.
						tr
							td filterDebounce
							td number
							td 0
							td Debounce delay in milliseconds before re-filtering / reloading data.
						tr
							td sortDebounce
							td number
							td 0
							td Debounce delay in milliseconds before re-sorting / reloading data.
						tr
							td batchSize
							td number | false
							td false
							td (Client-side) Sequential batch ingestion chunk size. When false, loads all data at once. When number, renders Batch 1 immediately and streams remaining batches in the background.
						tr
							td batchLoad
							td 'initially' | 'onDemand'
							td 'initially'
							td (Client-side) Batch ingestion loading strategy. 'initially' streams batches automatically, 'onDemand' defers until accessed.
						tr
							td maxCachedBatches
							td number | undefined
							td undefined
							td (Client-side) Maximum number of batches retained in #[code allData] at once; oldest loaded batches are evicted when exceeded during initial streaming or on-demand loading.
						tr
							td onBatchLoaded
							td
								| (event: 
								NuxtLink(to="/providers/types/IBatchLoadedEvent") IBatchLoadedEvent
								| ) =&gt; void
							td undefined
							td (Client-side) Telemetry callback fired each time a background batch arrives and ingests into provider memory.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
