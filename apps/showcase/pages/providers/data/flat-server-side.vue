<template lang="pug">
h1 Flat ServerSide DataProvider
p.api-description The CFlatServerDataProvider manages server-side structured flat data operations with pagination, sorting, and filtering configurations in mind.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Flat ServerSide DataProvider Details
					p ServerSide DataProviders format requests expected by a backend infrastructure where fetching, pagination, and sorting logic are all handled server-side for massive datasets.
					p 
						b Dependent Providers: 
						| Inherited by 
						NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
			template(#code)
				CodeBlock
					pre(v-pre).
						import { CFlatServerDataProvider } from '@katlux/providers'

						const provider = new CFlatServerDataProvider({
						    pageSize: 10,
						    currentPage: 1,
						    SSR: true
						})

						// Stable context key for Nuxt SSR hydration & cache reuse
						provider.setContextKey('server-items')

						// Custom handler for server-side fetching, filtering, and pagination
						await provider.setPageDataHandler(async (currentPage, pageSize, filter, sortList) => {
						    const response = await $fetch('/api/my-data', {
						        params: {
						            page: currentPage,
						            limit: pageSize,
						            filter: JSON.stringify(filter),
						            sort: JSON.stringify(sortList)
						        }
						    })

						    // Expected return format: { rows: Record&lt;string, unknown&gt;[], rowCount: number }
						    return {
						        rows: response.rows,
						        rowCount: response.rowCount
						    }
						})

						// Trigger initial load or refresh on demand
						await provider.refresh()
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
					| )
				p.api-description Configuration options passed upon initialization.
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
							td Number of items to track per page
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
							td Enables Nuxt #[code useAsyncData] SSR hydration (optional Nuxt server-side feature; default #[code false])
						tr
							td deduplicate
							td boolean
							td true
							td Enables request deduplication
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
				p.api-description Reactive state and methods for server-side processing.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Current active page (triggers reload)
						tr
							td pageSize
							td Ref&lt;number&gt;
							td Number of items per page (triggers reload)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total record count reported by the handler (upper-bound approximation while encrypted candidate verification has unverified server pages remaining)
						tr
							td isRowCountApproximate
							td boolean
							td True while encrypted candidate verification has unverified server candidate pages remaining; transitions to false once the stream is exhausted
						tr
							td rowCountMeta
							td IRowCountMeta
							td Structured accuracy metadata (accuracy, verifiedCount, upperBound, hasMore, refillCapped, refillPagesFetched) for encrypted pagination totals
						tr
							td loading
							td Ref&lt;boolean&gt;
							td Reactive loading state
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Current page results
						tr
							td unpaginatedData
							td TRow[] | null
							td Cached unpaginated rows from fetchAll() for the active query signature (null when invalidated)
						tr
							td allData
							td TRow[]
							td Returns cached unpaginatedData when valid for the current query, otherwise current page rows
						tr
							td hasPendingDebounce
							td boolean
							td True while a debounced filter or sort load is still pending
						tr
							td fetchAll
							td (opts?: { disableCache?: boolean; signal?: AbortSignal }) => Promise&lt;TRow[]&gt;
							td Side-channel fetch for the full unpaginated dataset (pageSize: 0) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount; discards stale/aborted responses and invalidates on filter, sort, refresh, encryption, or handler changes
						tr
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
								| ) => void
							td Sets the core function that fetches data from the server
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Core method that triggers the data handler
						tr
							td setFilter
							td
								| (filter: 
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								|  | null) => void
							td Updates filter and resets pagination
						tr
							td setSortList
							td
								| (sort: 
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []) => void
							td Updates sorting and resets pagination
						tr
							td setContextKey
							td (key: string) => void
							td Sets a stable key for Nuxt hydration and caching
		KPanel
			template(#header) Expected Row Structure
			p.api-description Each row returned by your #[code setPageDataHandler] must be a plain object with a unique identifier field (default: #[code id]). Your handler is responsible for pagination, filtering, and sorting — the provider only forwards the current state parameters.
			CodeBlock(lang="typescript")
				pre.
					// Handler return shape
					return {
					    rowCount: 42,          // total matching records
					    rows: [                 // current page slice only
					        { id: 1, name: 'Alice', role: 'Admin' },
					        { id: 2, name: 'Bob',   role: 'User'  }
					    ]
					}
			p.api-description The #[code id] field name is configurable via the #[code idKey] constructor option.
		KPanel
			template(#header) Protected Extension Hooks (Subclassing)
			p.api-description
				strong Advanced / Internal Subclassing API: 
				| The following #[code protected] methods are intended strictly for subclasses extending #[code CFlatServerDataProvider] (such as #[code CAPIFlatServerDataProvider]), not as standard public API.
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
						td Clears cached #[code fetchAll()] unpaginated results and increments the internal fetch request ID to discard in-flight responses.
					tr
						td
							code protected _invalidateRangeCache
						td
							code _invalidateRangeCache(): void
						td Clears the side-channel virtual scroll page cache (#[code _rangeCache]) and in-flight range page promises.
					tr
						td
							code protected _invalidateVerifiedStream
						td
							code _invalidateVerifiedStream(): void
						td Resets the post-verified candidate stream used for encrypted server-side filtering.
					tr
						td
							code protected onFilterUpdated / onSortUpdated
						td
							code onFilterUpdated(): void / onSortUpdated(): void
						td Overrides #[code ADataProvider] hooks to automatically invalidate unpaginated cache whenever filters or sorts change.
		KPanel
			template(#header) Encrypted Negated-Search Performance Note
			p.api-description
				| Negated trigram and range-bucket filters (#[code not], #[code nor], #[code nand] with approximate descendants, scalar #[code nin]/#[code notin] substring inputs, negated range operators, and unbounded bucket-only #[code !=]/#[code nin]) rewrite to a match-all Stage-1 filter and verify client-side, scanning #[code ≈ pageSize / p] rows per page (independent of table size; rare 1% term at #[code pageSize = 50] scans ~51 rows, very common 95% term needs ~1,000 rows and returns short pages at default #[code maxCandidateRefillPages = 3] with approximate #[code rowCount]). Parallel refill (#[code candidateRefillConcurrency]) lowers latency, #[strong not] rows scanned. Negated blind-index equality (#[code !=]/#[code ne]/#[code nin] with #[code Array]/#[code Set] on #[code *_bidx]) is exact on the server with no match-all cost (aside from #[code null] or sub-#[code minSearchLength] terms). For large tables, pair negations with positive server-evaluable #[code AND] clauses and use keyset (cursor) pagination inside your #[code setPageDataHandler] implementation. See #[NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search] for full details.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
