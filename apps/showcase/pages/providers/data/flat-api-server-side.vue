<template lang="pug">
h1 Flat API ServerSide DataProvider
p.api-description The CAPIFlatServerDataProvider connects the ServerSide flat logic with the RequestProvider to seamlessly interact with remote server endpoints expecting pagination and sorting queries.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) Flat API ServerSide Details
						p Designed to power Datatables and Lists by automatically pushing route queries to backend API structures. #[em (Works with any backend implementing this query contract; the example server handler uses Nuxt Nitro.)]
						p 
							b Extends: 
							NuxtLink(to="/providers/data/flat-server-side") Flat ServerSide DataProvider
							br
							b Uses: 
							NuxtLink(to="/providers/request/request-provider") RequestProvider
					KPanel.flat-server-demo-panel
						template(#header) Interactive Server-Side Filter &amp; Sort Demo
						p.api-description Filter records or click a column header to dispatch live server-side queries via #[code CAPIFlatServerDataProvider] to #[code /api/exampleDataList].
						KGrid.demo-controls(gap="sm" align="center" wrap="wrap")
							KTextbox(
								v-model="filterText"
								placeholder="Filter by name..."
								showClear
							)
							KButton(type="light" size="small" :disabled="isLoading" @click="refreshDemo") Refresh
							span.loading-indicator(role="status" aria-live="polite" :data-loading="String(isLoading)")
								KLoader(v-if="isLoading" :loading="true" size="small")
								span.loading-label {{ isLoading ? 'Loading...' : 'Idle' }}
						.query-telemetry(aria-live="polite")
							span.telemetry-label Last Request:
							code.telemetry-url {{ lastRequestSummary }}
						ClientOnly
							KDatatable(
								:dataProvider="demoProvider"
								:visibleFields="['id', 'name', 'email']"
								:columnHeaders="{ id: 'ID', name: 'Name', email: 'Email' }"
								urlPageParam="flatServerDemoPage"
							)
								template(#header-id)
									button.sort-header-btn(type="button" @click="toggleSort('id')")
										span ID
										span.sort-indicator {{ getSortIndicator('id') }}
								template(#header-name)
									button.sort-header-btn(type="button" @click="toggleSort('name')")
										span Name
										span.sort-indicator {{ getSortIndicator('name') }}
								template(#header-email)
									button.sort-header-btn(type="button" @click="toggleSort('email')")
										span Email
										span.sort-indicator {{ getSortIndicator('email') }}
			template(#code)
				CodeBlock
					pre.
						// --- Client Side (Vue) ---
						import { CAPIFlatServerDataProvider } from '@katlux/providers'

						const provider = new CAPIFlatServerDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000
						})

						await provider.setAPIUrl('/api/v1/users/search')
						// Automatically initiates: GET /api/v1/users/search?pageNumber=1&pageSize=10

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/users/search.get.ts
						export default defineEventHandler(async (event) => {
						    const query = getQuery(event)

						    // The provider automatically sends these 4 parameters as URL query strings:
						    //   pageNumber  — number string — current page (e.g. "1"), parse with parseInt
						    //   pageSize    — number string — items per page (e.g. "10"), parse with parseInt
						    //   sortList    — IDataSort[] serialized as JSON string — deserialize with JSON.parse
						    //   filter      — IDataFilter serialized as JSON string — deserialize with JSON.parse
						    const pageNumber = parseInt(query.pageNumber as string) || 1
						    const pageSize   = parseInt(query.pageSize   as string) || 10
						    const sortList   = query.sortList ? JSON.parse(query.sortList as string) : []
						    const filter     = query.filter    ? JSON.parse(query.filter    as string) : null

						    // Apply the parameters to your database / ORM layer
						    const { rows, count } = await fetchDatabaseUsers(pageNumber, pageSize, sortList, filter)

						    // Return shape must be: { rows: Array&lt;any&gt;, rowCount: number }
						    return {
						        rows: rows,
						        rowCount: count
						    }
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties (IDataProviderOptions)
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
							td Number of items to fetch per page (sent to API)
						tr
							td currentPage
							td number
							td 1
							td Initial page number (sent to API)
						tr
							td filter
							td IDataFilter
							td null
							td Initial filter (sent as query object to API)
						tr
							td sortList
							td IDataSort[]
							td []
							td Initial sorting (sent as query object to API)
						tr
							td SSR
							td boolean
							td false
							td Enables Nuxt useAsyncData integration for SEO and hydration
						tr
							td cacheStrategy
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td null
							td Strategy for caching API responses via RequestProvider
						tr
							td cacheLifetime
							td number
							td 0
							td TTL for API response cache
						tr
							td deduplicate
							td boolean
							td true
							td Prevents duplicate concurrent requests
						tr
							td refreshOnMutation
							td boolean
							td true
							td Re-runs refresh automatically on delete
						tr
							td maxCandidateRefillPages
							td number
							td 3
							td Bounded maximum of server page fetches per page load during encrypted candidate verification (hard cap: 20)
						tr
							td candidateRefillConcurrency
							td number
							td 2
							td Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (hard cap: 10; set to 1 for sequential refills)
						tr
							td queryMethod
							td 'GET' | 'POST'
							td undefined
							td Explicit HTTP method override for read queries. When omitted, encrypted-field filters and sorts default to 'POST' JSON body while non-encrypted queries use 'GET'. Set 'POST' for all queries, or 'GET' to opt out for legacy GET-only servers.
						tr
							td queryUrl
							td string
							td undefined
							td Optional dedicated endpoint URL for POST JSON-body queries (prevents collision with POST create() on apiUrl).
						tr
							td filterTransport
							td 'query' | 'body' | 'auto'
							td undefined
							td Query transport mode. Default (omitted): POST JSON body whenever an active filter or sort list references encrypted fields, GET otherwise. 'query' forces GET (opt-out for legacy GET-only servers), 'body' always uses POST JSON body, and 'auto' uses POST for encrypted queries or when the GET URL exceeds queryLengthThreshold.
						tr
							td queryLengthThreshold
							td number
							td 2048
							td URL character-length threshold for non-encrypted queries when filterTransport is 'auto'.
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Reactive state and methods for controlling the server-side data flow.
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
							td Current items per page (triggers reload)
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Current active page (triggers reload)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total records reported by the API (upper-bound approximation when isRowCountApproximate is true)
						tr
							td isRowCountApproximate
							td boolean
							td True when encrypted candidate verification has unverified server pages remaining; false when exact
						tr
							td rowCountMeta
							td IRowCountMeta
							td Structured accuracy bounds (accuracy, verifiedCount, upperBound, hasMore, refillCapped, refillPagesFetched)
						tr
							td loading
							td Ref&lt;boolean&gt;
							td API request pending state
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Reactive array of the current page's results
						tr
							td unpaginatedData
							td TRow[] | null
							td Cached unpaginated rows from fetchAll() for the active query signature (null when invalidated)
						tr
							td allData
							td TRow[]
							td Returns cached unpaginatedData when valid for the current query, otherwise current page rows
						tr
							td fetchAll
							td (opts?: { disableCache?: boolean; signal?: AbortSignal }) => Promise&lt;TRow[]&gt;
							td Side-channel fetch for the full unpaginated dataset (pageSize: 0) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td Target API endpoint
						tr
							td setAPIUrl
							td (url: string) => Promise&lt;void&gt;
							td Sets URL and initializes the page handler
						tr
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
								| ) => void
							td Overrides the default HTTP API fetch handler with custom data loading logic.
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Triggers a fresh API fetch via useAsyncData
						tr
							td setFilter
							td (filter: IDataFilter | null) => void
							td Updates filter and resets to page 1
						tr
							td setSortList
							td (sort: IDataSort[]) => void
							td Updates sorting and resets to page 1
			KPanel
				template(#header) Expected API Parameters
				p.api-description For non-encrypted queries, the provider appends these four parameters to the GET URL query string by default. Whenever an active filter or sort list references an encrypted field — or when configured with POST JSON-body transport (#[code queryMethod: 'POST'], #[code filterTransport: 'body'], or #[code filterTransport: 'auto'] above #[code queryLengthThreshold]) — the entire payload is sent in the POST JSON request body to #[code queryUrl || apiUrl] with no search tokens or bucket labels in the URL. Existing GET-only servers can migrate by exposing a POST query route at #[code queryUrl] (or temporarily opt out with #[code filterTransport: 'query'] or #[code queryMethod: 'GET']).
				CodeBlock(lang="typescript")
					pre.
						// Default GET URL example (non-encrypted queries):
						// GET /api/v1/users?pageNumber=2&pageSize=10&sortList=[...]&filter={...}

						// Automatic POST JSON body example (encrypted-field filters/sorts, or explicit POST/body/auto):
						// POST /api/v1/users/search  (uses queryUrl || apiUrl)
						// { "pageNumber": 2, "pageSize": 10, "sortList": [...], "filter": { ... } }

						// Legacy GET-only server opt-out:
						// new CAPIFlatServerDataProvider({ filterTransport: 'query', encryption: { ... } })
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
				CodeBlock(lang="typescript")
					pre.
						// IDataSort shape
						interface IDataSort {
						    field: string       // column / field name to sort by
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
				p.api-description Each row returned by the API must be a plain object. The only hard requirement is a unique identifier field (default: #[code id]). All other fields are up to your data model.
				CodeBlock(lang="typescript")
					pre.
						// Minimal row — just needs a unique key
						{ id: 1, name: 'Alice', role: 'Admin' }

						// Server response shape
						{
						    rowCount: 42,          // total records (used for pagination)
						    rows: [                 // current page slice
						        { id: 1, name: 'Alice', role: 'Admin' },
						        { id: 2, name: 'Bob',   role: 'User'  }
						    ]
						}
				p.api-description The #[code id] field name is configurable via the #[code idKey] constructor option.
			KPanel
				template(#header) Encrypted Negated-Search Performance &amp; Candidate Verification
				p.api-description
					| When querying encrypted fields, #[strong negated trigram and range-bucket filters] (#[code not], #[code nor], #[code nand] with approximate descendants, scalar #[code nin]/#[code notin] substring inputs, negated range operators, and unbounded bucket-only #[code !=]/#[code nin]) cannot be evaluated exactly by a zero-knowledge server because trigram and bucket indexes are candidate supersets. They are rewritten to a match-all Stage-1 filter (#[code { operator: 'and', field: [], active: true }]) with zero query-term leakage and verified client-side after decryption. By contrast, #[strong negated blind-index equality] (#[code !=]/#[code ne]/#[code nin] with #[code Array]/#[code Set] input on #[code *_bidx]) expands to exact server-side #[code NotIn] with no match-all scanning cost (except when #[code null] or a sub-#[code minSearchLength] term triggers verification).
				ul
					li #[strong Cost Model:] Rows scanned per page is #[code ≈ pageSize / p] (where #[code p] is the pass rate), depending on how common the negated term is — not on total table size. On a 10M-row table with #[code pageSize = 50]: a rare negated term (1% match, #[code p = 0.99]) scans ~51 rows (~1–2 pages); a very common negated term (95% match, #[code p = 0.05]) needs ~1,000 rows (~20 pages), hits default #[code maxCandidateRefillPages = 3] (150 rows scanned), and returns a short page (~7–8 rows).
					li #[strong Limits &amp; Refill Budget:] Under-filled pages stop at #[code maxCandidateRefillPages] (default #[code 3], hard cap #[code 20]) with #[code rowCountMeta.refillCapped = true]; #[code rowCount] is an upper-bound approximation (#[code isRowCountApproximate = true]) until stream exhaustion; deep-page jumps are unavailable or approximate; and #[code fetchAll()] sends a single unpaginated #[code pageSize: 0] request (enforce backend row caps for multi-million-row tables). #[code candidateRefillConcurrency] (default #[code 2], hard cap #[code 10]) reduces wall-clock latency via parallel waves, #[strong not] the number of rows scanned.
					li #[strong Recommended Mitigations:] Combine negated clauses with positive server-evaluable #[code AND] filters (tenant, date range, status, or exact blind-index equality); implement keyset (cursor) pagination in your backend handler for large tables; avoid negated searches on very common terms; keep #[code decryptOnSSR: false] unless encrypted SSR search is explicitly intended; and set a sensible #[code minSearchLength] (&ge; 3 post-normalization). See #[NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search] for the full cost matrix and threat model.
</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue'
import { CAPIFlatServerDataProvider, EDataFilterOperator } from '@katlux/providers'

definePageMeta({})

const filterText = ref('')
const sortState = ref<{ field: string; direction: 'asc' | 'desc' }[]>([])
const lastQueryParams = ref<Record<string, string | number>>({
	pageNumber: 1,
	pageSize: 10
})

const demoProvider = new CAPIFlatServerDataProvider({
	pageSize: 10
})

const isLoading = ref(false)

const lastRequestSummary = computed(() => {
	const params = new URLSearchParams()
	for (const [key, val] of Object.entries(lastQueryParams.value)) {
		params.set(key, String(val))
	}
	return `/api/exampleDataList?${params.toString()}`
})

function updateTelemetry() {
	isLoading.value = Boolean(demoProvider.loading)
	const next: Record<string, string | number> = {
		pageNumber: demoProvider.currentPage || 1,
		pageSize: demoProvider.pageSize || 10
	}
	if (sortState.value.length > 0) {
		next.sortList = JSON.stringify(sortState.value)
	}
	const activeFilter = demoProvider.filter
	if (activeFilter && activeFilter.active) {
		next.filter = JSON.stringify(activeFilter)
	}
	lastQueryParams.value = next
}

demoProvider.subscribe(() => {
	updateTelemetry()
})

function toggleSort(field: string) {
	const existing = sortState.value.find(s => s.field === field)
	const nextDir: 'asc' | 'desc' = existing?.direction === 'desc' ? 'asc' : 'desc'
	sortState.value = [{ field, direction: nextDir }]
	demoProvider.setSortList(sortState.value, true)
	updateTelemetry()
}

function getSortIndicator(field: string): string {
	const found = sortState.value.find(s => s.field === field)
	if (!found) return '↕'
	return found.direction === 'asc' ? '↑' : '↓'
}

function refreshDemo() {
	demoProvider.refresh(true)
	updateTelemetry()
}

watch(filterText, (val) => {
	const trimmed = val.trim()
	if (trimmed) {
		demoProvider.setFilter({
			active: true,
			field: {
				name: {
					operator: EDataFilterOperator.Contains,
					value: trimmed
				}
			},
			operator: EDataFilterOperator.And
		}, true)
	} else {
		demoProvider.setFilter({
			active: false,
			field: {},
			operator: EDataFilterOperator.And
		}, true)
	}
	updateTelemetry()
})

onMounted(() => {
	demoProvider.setAPIUrl('/api/exampleDataList')
	updateTelemetry()
})
</script>

<style lang="scss" scoped>
.demo-controls {
	margin-bottom: var(--spacing-sm, 0.75rem);
}

.loading-indicator {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-xs, 0.375rem);
	font-size: var(--font-size-sm, 0.875rem);
	color: var(--font-color-secondary, #64748b);
}

.query-telemetry {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-xs, 0.5rem);
	padding: var(--spacing-xs, 0.5rem) var(--spacing-sm, 0.75rem);
	margin-bottom: var(--spacing-sm, 0.75rem);
	background: var(--surface-ground, #f8fafc);
	border: 1px solid var(--border-color-default, #e2e8f0);
	border-radius: var(--border-radius-md, 6px);
}

.telemetry-label {
	font-size: var(--font-size-xs, 0.75rem);
	font-weight: 600;
	color: var(--font-color-secondary, #64748b);
}

.telemetry-url {
	font-size: var(--font-size-xs, 0.75rem);
	word-break: break-all;
}

.sort-header-btn {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-xs, 0.375rem);
	background: transparent;
	border: none;
	padding: 0;
	font: inherit;
	font-weight: 600;
	color: inherit;
	cursor: pointer;
}

.sort-indicator {
	font-size: var(--font-size-xs, 0.75rem);
	opacity: 0.75;
}
</style>
