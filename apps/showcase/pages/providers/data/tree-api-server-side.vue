<template lang="pug">
h1 Tree API ServerSide DataProvider
p.api-description The CAPITreeServerDataProvider connects the ServerSide tree logic with the RequestProvider to seamlessly interact with remote server endpoints expecting node expansion queries.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) Tree API ServerSide Details
						p Designed to power TreeViews and hierarchical structures by automatically pushing route queries to backend API structures. #[em (Works with any backend implementing this query contract; the example server handler uses Nuxt Nitro.)]
						p 
							b Extends: 
							NuxtLink(to="/providers/data/tree-server-side") Tree ServerSide DataProvider
							br
							b Uses: 
							NuxtLink(to="/providers/request/request-provider") RequestProvider
					KPanel.tree-server-demo-panel
						template(#header) Interactive Server-Side Lazy-Loading Tree Demo
						p.api-description Expand any folder node to dispatch a live server request with #[code expandedNodes] to #[code /api/treeDataList] and lazy-load its children.
						KGrid.demo-controls(gap="sm" align="center" wrap="wrap")
							KButton(type="light" size="small" :disabled="isLoading" @click="collapseAllNodes") Collapse All
							KButton(type="light" size="small" :disabled="isLoading" @click="refreshTree") Refresh
							span.loading-indicator(role="status" aria-live="polite" :data-loading="String(isLoading)")
								KLoader(v-if="isLoading" :loading="true" size="small")
								span.loading-label {{ isLoading ? 'Loading...' : 'Idle' }}
						.query-telemetry(aria-live="polite")
							span.telemetry-label Last Request:
							code.telemetry-url {{ lastRequestSummary }}
						ClientOnly
							KTree(
								:dataProvider="treeProvider"
								labelField="name"
							)
								template(#item="{ node, data }")
									.custom-node
										KIcon(v-if="data.type === 'folder'" iconname="folder" width="16" height="16")
										KIcon(v-else iconname="file" width="16" height="16")
										span.node-text {{ data.name }}
										small.node-id (ID: {{ node.id }})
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
							td unpaginatedData
							td TRow[] | null
							td Cached unpaginated tree rows from fetchAll() for the active query signature (null when invalidated)
						tr
							td allData
							td TRow[]
							td Returns cached unpaginated tree rows when valid for the current query signature
						tr
							td fetchAll
							td (opts?: { disableCache?: boolean; signal?: AbortSignal }) => Promise&lt;TRow[]&gt;
							td Side-channel fetch for the full unpaginated tree dataset (pageSize: 0) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount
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
				p.api-description For non-encrypted queries, the provider appends these parameters to the GET URL query string by default. Whenever an active filter or sort list references an encrypted field — or when configured with POST JSON-body transport (#[code queryMethod: 'POST'], #[code filterTransport: 'body'], or #[code filterTransport: 'auto'] above #[code queryLengthThreshold]) — the entire payload is sent in the POST JSON body to #[code queryUrl || apiUrl] (with #[code expandedNodes] passed as a native JSON array and no search tokens in the URL). Existing GET-only servers can migrate by exposing a POST query route at #[code queryUrl] (or temporarily opt out with #[code filterTransport: 'query'] or #[code queryMethod: 'GET']).
				CodeBlock(lang="typescript")
					pre.
						// Default GET URL example (non-encrypted queries):
						// GET /api/v1/taxonomy?pageNumber=1&pageSize=10&sortList=[...]&filter={...}&expandedNodes=[1,4]&parentKey=parentId&idKey=id&paginateBy=all&expandedByDefault=false

						// Automatic POST JSON body example (encrypted-field filters/sorts, or explicit POST/body/auto):
						// POST /api/v1/taxonomy/search  (uses queryUrl || apiUrl)
						// { "pageNumber": 1, "pageSize": 10, "sortList": [...], "filter": {...}, "expandedNodes": [1, 4], "parentKey": "parentId", "idKey": "id", "paginateBy": "all", "expandedByDefault": false }

						// Legacy GET-only server opt-out:
						// new CAPITreeServerDataProvider({ filterTransport: 'query', encryption: { ... } })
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
			KPanel
				template(#header) Encrypted Negated-Search Performance &amp; Candidate Verification
				p.api-description
					| When querying encrypted tree fields, #[strong negated trigram and range-bucket filters] (#[code not], #[code nor], #[code nand] with approximate descendants, scalar #[code nin]/#[code notin] substring inputs, negated range operators, and unbounded bucket-only #[code !=]/#[code nin]) cannot be evaluated exactly on a zero-knowledge server because trigram and bucket indexes are candidate supersets. They are rewritten to a match-all Stage-1 filter (#[code { operator: 'and', field: [], active: true }]) with zero query-term leakage and verified client-side after decryption. By contrast, #[strong negated blind-index equality] (#[code !=]/#[code ne]/#[code nin] with #[code Array]/#[code Set] input on #[code *_bidx]) expands to exact server-side #[code NotIn] with no match-all cost (except when #[code null] or a sub-#[code minSearchLength] term triggers verification).
				ul
					li #[strong Cost Model:] Rows scanned per page is #[code ≈ pageSize / p] (where #[code p] is the pass rate), depending on how common the negated term is — not on total table size. On a 10M-row table with #[code pageSize = 50]: a rare negated term (1% match, #[code p = 0.99]) scans ~51 rows (~1–2 pages); a very common negated term (95% match, #[code p = 0.05]) needs ~1,000 rows (~20 pages), hits default #[code maxCandidateRefillPages = 3] (150 rows scanned), and returns a short page (~7–8 rows).
					li #[strong Limits &amp; Refill Budget:] Under-filled pages stop at #[code maxCandidateRefillPages] (default #[code 3], hard cap #[code 20]) with #[code rowCountMeta.refillCapped = true]; #[code rowCount] is an upper-bound approximation (#[code isRowCountApproximate = true]) until stream exhaustion; deep-page jumps are unavailable or approximate; and candidate-verification #[code fetchAll()] is capped at #[code MAX_FETCH_ALL_CANDIDATE_PAGES = 100] server pages. #[code candidateRefillConcurrency] (default #[code 2], hard cap #[code 10]) reduces wall-clock latency via parallel waves, #[strong not] the number of rows scanned.
					li #[strong Recommended Mitigations:] Combine negated clauses with positive server-evaluable #[code AND] filters (tenant, date range, status, or exact blind-index equality); implement keyset (cursor) pagination in your backend handler for large trees; avoid negated searches on very common terms; keep #[code decryptOnSSR: false] unless encrypted SSR search is explicitly intended; and set a sensible #[code minSearchLength] (&ge; 3 post-normalization). See #[NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search] for the full cost matrix and threat model.
</template>

<script lang="ts" setup>
import { ref, computed, onMounted } from 'vue'
import { CAPITreeServerDataProvider } from '@katlux/providers'

definePageMeta({})

const treeProvider = new CAPITreeServerDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	paginateBy: 'root',
	pageSize: 10
})

const isLoading = ref(false)
const expandedNodeIds = ref<(string | number)[]>([])
const currentPage = ref(1)
const pageSize = ref(10)

function syncTreeTelemetry() {
	isLoading.value = Boolean(treeProvider.loading)
	const raw = treeProvider.expandedNodes
	expandedNodeIds.value = Array.from(raw instanceof Set ? raw : raw || [])
	currentPage.value = treeProvider.currentPage || 1
	pageSize.value = treeProvider.pageSize || 10
}

treeProvider.subscribe(() => {
	syncTreeTelemetry()
})

const lastRequestSummary = computed(() => {
	const params = new URLSearchParams({
		pageNumber: String(currentPage.value),
		pageSize: String(pageSize.value),
		expandedNodes: JSON.stringify(expandedNodeIds.value),
		parentKey: 'parentId',
		idKey: 'id',
		paginateBy: 'root'
	})
	return `/api/treeDataList?${params.toString()}`
})

function collapseAllNodes() {
	treeProvider.collapseAll()
	syncTreeTelemetry()
}

function refreshTree() {
	treeProvider.refresh(true)
	syncTreeTelemetry()
}

onMounted(() => {
	treeProvider.setAPIUrl('/api/treeDataList')
	syncTreeTelemetry()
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

.custom-node {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-xs, 0.375rem);
}

.node-id {
	color: var(--font-color-secondary, #64748b);
}
</style>
