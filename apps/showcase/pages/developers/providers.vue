<template lang="pug">
.page-developers-providers
	.header-section
		h1 Katlux Providers Development
		p.lead Isomorphic Data, Cache, and Request Providers for state management, client/server side caching, and API data fetching.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/providers
		.banner-item
			strong Target Path:
			code packages/katlux-providers
		.banner-item
			strong Type:
			span TypeScript Library

	KTabs
		KTabItem(title="Provider Architecture" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Framework-Agnostic Architecture
					p The #[code @katlux/providers] package is a 100% standalone, zero-framework-dependency TypeScript library. It works seamlessly in Node.js, CLI applications, Vanilla JS, React, Svelte, and Vue 3 / Nuxt 3.
					ul.guideline-list
						li #[strong Data Providers:] #[code CFlatClientDataProvider], #[code CFlatServerDataProvider], #[code CTreeClientDataProvider], #[code CTreeServerDataProvider], #[code CAPIFlatClientDataProvider], #[code CAPIFlatServerDataProvider] - handle client/server filtering, sorting, pagination, and tree hierarchies.
						li #[strong Observer Pattern:] Standalone event-driven updates via #[code provider.subscribe((state) => ...)] and snapshot retrieval via #[code provider.getState()].
						li #[strong Framework-Agnostic State:] Access native properties directly (#[code provider.pageData], #[code provider.loading], #[code provider.currentPage], #[code provider.rowCount]) with zero framework overhead.
						li #[strong Vue 3 Bridge:] Use #[code useDataProvider(provider)] from #[code @katlux/toolkit] for idiomatic Vue refs with automatic lifecycle cleanup (#[code onScopeDispose]) and zero SSR memory leaks.
						li #[strong Cache Providers:] Isomorphic caching mechanisms including Cookie, IndexedDB, Memory, LocalStorage, Application Cache, and Session Cache strategies.
						li #[strong Request Providers:] Encapsulated API fetchers with automatic retry logic, caching strategies (#[code ECacheStrategy]), request deduplication, and error handling.
					.info-banner
						p For full monorepo environment setup and local dev commands, visit the #[NuxtLink(to="/developers/showcase") Katlux Showcase Development] guide.

				KPanel
					template(#header) Package Structure
					CodeBlock(lang="text")
						pre.
							packages/katlux-providers/
							├── services/
							│   ├── DataProvider/   # ADataProvider, AAPIDataProvider, Flat & Tree providers
							│   ├── CacheProvider/  # CMemoryCache, CIndexedDBCache, CLocalStorageCache, etc.
							│   ├── RequestProvider/# RequestProvider, RequestQueue, RequestProviderRegistry
							│   ├── utils/          # filterLogic, sortLogic, debounce
							│   ├── types.ts        # Interfaces, enums & type definitions
							│   └── index.ts        # Package export barrel
							├── package.json
							└── tsconfig.json

		KTabItem(title="Vue 3 & Custom Implementation")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Vue 3 Composable Bridge (useDataProvider)
					p In Vue 3 and Nuxt 3 components, use #[code useDataProvider] from #[code @katlux/toolkit] to reactively bridge any provider:
					CodeBlock(lang="typescript")
						pre.
							import { CFlatClientDataProvider } from '@katlux/providers'
							import { useDataProvider } from '#toolkit/composables/useDataProvider'

							const provider = new CFlatClientDataProvider({ pageSize: 10 })
							provider.setData(myItems)

							// Reactive Vue 3 refs with auto-cleanup on unmount / scope dispose:
							const {
							  pageData,
							  rowCount,
							  loading,
							  currentPage,
							  pageSize,
							  setFilter,
							  setCurrentPage,
							  refresh
							} = useDataProvider(provider)

				KPanel
					template(#header) Virtual Dataset & Viewport Windowing (useVirtualDataset)
					p For rendering massive datasets (10,000+ rows) with DOM viewport virtualization, row delivery caching, and off-screen encryption retention, use #[code useVirtualDataset]:
					CodeBlock(lang="typescript")
						pre.
							import { CAPIFlatServerDataProvider } from '@katlux/providers'
							import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'

							const provider = new CAPIFlatServerDataProvider({
							  url: '/api/records',
							  pageSize: 50,
							  isVirtual: true
							})

							const scrollContainerRef = ref&lt;HTMLElement | null&gt;(null)

							// Centralized virtual dataset bridge:
							const {
							  visibleRows,          // Sliced array of visible items for current scroll offset
							  topSpacerHeight,      // px height for top spacer element
							  bottomSpacerHeight,   // px height for bottom spacer element
							  startIndex,           // Zero-based index of first visible row
							  endIndex,             // Zero-based index of last visible row
							  selectedRows,         // Reactive selection array
							  toggleSelection,      // (row) =&gt; void
							  toggleSelectAll,      // () =&gt; void
							  onScroll,             // Bind to container @scroll event
							  loading
							} = useVirtualDataset({
							  provider,
							  itemHeight: 40,
							  viewportHeight: 500,
							  scrollContainerRef
							})

				KPanel
					template(#header) Implementing Custom Data Providers
					p Extend the base data provider class #[code ADataProvider] to implement custom backends:
					CodeBlock(lang="typescript")
						pre.
							import { ADataProvider, type IDataProviderOptions } from '@katlux/providers'

							export class CustomBackendDataProvider extends ADataProvider {
							  constructor(options?: IDataProviderOptions) {
							    super(options)
							  }

							  async loadPageData(options?: { disableCache?: boolean }): Promise&lt;void&gt; {
							    this.loading = true
							    this.error = null
							    try {
							      const res = await myFetchApi({
							        page: this.currentPage,
							        size: this.pageSize,
							        filter: this.filter,
							        sort: this.sortList,
							      })
							      this.pageData = res.items
							      this.rowCount = res.total
							    } catch (err) {
							      this.error = err
							    } finally {
							      this.loading = false
							      this.notify()
							    }
							  }
							}

		KTabItem(title="Two-Way State & Pinia (Alpha)")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 3-Tier State Binding Architecture (Alpha)
					p Katlux is currently evaluating three complementary state synchronization approaches for developers who need to mirror data provider state into global stores (e.g., Pinia), browser URL query parameters, or local components.
					.info-banner
						p #[strong Alpha Tester Invitation:] All three tiers are fully active and tested in this alpha release. You can adopt any combination depending on your architecture. Please provide feedback on which approach best suits your team workflows.

				KPanel
					template(#header) Tier 1: Agnostic Provider State API
					p Standalone methods on #[code ADataProvider] with zero UI framework dependencies. Ideal for vanilla TypeScript, testing, SSR hydration, and micro-frontend state persistence.
					ul.guideline-list
						li #[code getState()]: Returns a clean snapshot of pagination, filters, and sorting.
						li #[code setState(partial, options)]: Atomically updates provider state. Supports #[code silent: true] to suppress automatic re-fetching.
						li #[code onStateChange(listener)]: Subscribes to targeted state changes, returning an unsubscribe function.
						li #[code serializeState()] &amp; #[code deserializeState()]: URL-safe query string conversion for bookmarkable search/filter states.
					CodeBlock(lang="typescript")
						pre.
							// Pure TypeScript / Node / React / Pinia direct sync:
							const state = provider.getState()
							// { currentPage: 1, pageSize: 10, filter: null, sortList: [] }

							// Direct update:
							provider.setState({ currentPage: 2, pageSize: 25 })

							// Serialize to URL query string:
							const queryStr = provider.serializeState()
							// "page=2&pageSize=25"

							// Deserialize and restore state:
							provider.deserializeState(queryStr)

				KPanel
					template(#header) Tier 2: Vue 3 Bridge (useDataProvider + Pinia)
					p Connect an existing Pinia store or reactive refs directly to #[code useDataProvider]. Bidirectional updates are automatically synchronized with built-in recursion guards to prevent infinite loops.
					CodeBlock(lang="typescript")
						pre.
							// 1. Define your Pinia Store
							import { defineStore } from 'pinia'
							import { ref } from 'vue'

							export const useCatalogStore = defineStore('catalog', () => {
							  const currentPage = ref(1)
							  const pageSize = ref(20)
							  const filter = ref(null)
							  const sortList = ref([])

							  return { currentPage, pageSize, filter, sortList }
							})

							// 2. In your Vue / Nuxt Component:
							import { useCatalogStore } from '~/stores/catalog'
							import { useDataProvider } from '#toolkit/composables/useDataProvider'
							import { storeToRefs } from 'pinia'

							const store = useCatalogStore()
							const { currentPage, pageSize, filter, sortList } = storeToRefs(store)

							// Provider automatically syncs two-way with Pinia:
							const { pageData, loading } = useDataProvider(myProvider, {
							  currentPage,
							  pageSize,
							  filter,
							  sortList
							})

				KPanel
					template(#header) Tier 3: Native Component-Level Two-Way Bindings
					p For developers who prefer declarative template bindings without composing store refs manually, all Katlux data components expose native #[code v-model:*] props:
					CodeBlock(lang="pug")
						pre.
							// Two-way bound KDatatable
							KDatatable(
							  :dataProvider="provider"
							  v-model:currentPage="store.currentPage"
							  v-model:pageSize="store.pageSize"
							  v-model:filter="store.filter"
							  v-model:sortList="store.sortList"
							  v-model:selectedRows="store.selectedRows"
							  v-model:selectAll="store.selectAll"
							)

							// Standalone or Provider-Bound KPagination
							KPagination(
							  :dataProvider="provider"
							  v-model:currentPage="store.currentPage"
							  v-model:pageSize="store.pageSize"
							)

							// KCombobox with search & virtual scroll awareness
							KCombobox(
							  :dataProvider="provider"
							  v-model:searchtext="searchQuery"
							  @scroll-state-change="onScrollStateChange"
							)

							// KProductList eCommerce Block
							KProductList(
							  :dataProvider="provider"
							  v-model:currentPage="store.currentPage"
							  v-model:pageSize="store.pageSize"
							)

				KPanel
					template(#header) Alpha Architectural Comparison Matrix
					table.comparison-table
						thead
							tr
								th Approach
								th Best Suited For
								th Framework Coupling
								th Ergonomics
								th SSR &amp; Hydration
						tbody
							tr
								td #[strong Tier 1: Agnostic Provider State]
								td Micro-frontends, vanilla JS, React/Svelte, SSR serialization
								td Zero (Pure TypeScript)
								td Programmatic (imperative)
								td Excellent (native #[code serializeState])
							tr
								td #[strong Tier 2: useDataProvider Bridge]
								td Pinia stores, Nuxt 3 composables, reactive state sync
								td Vue 3 / Nuxt 3
								td High (auto-subscribing refs)
								td Automatic (Vue reactive lifecycle)
							tr
								td #[strong Tier 3: Component v-model:*]
								td Rapid UI templates, local page state, declarative Pug/HTML
								td Vue 3 Template
								td Highest (standard Vue template syntax)
								td Standard Vue prop hydration
</template>

<script lang="ts" setup>
// Katlux Providers Developer Guide
</script>

<style lang="scss" scoped>
.page-developers-providers {
	padding-bottom: var(--gap-lg, 2rem);

	.header-section {
		margin-bottom: 1.5rem;

		h1 {
			font-size: 2.2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading, #111827);
		}

		.lead {
			font-size: 1.1rem;
			color: var(--font-color-secondary, #4b5563);
			line-height: 1.6;
		}
	}

	.package-banner {
		background-color: var(--background-color-medium, #f8fafc);
		border: 1px solid var(--border-color-medium, #e2e8f0);
		border-left: 4px solid var(--color-primary-500, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		align-items: center;
		margin-bottom: 1.5rem;

		.banner-item {
			font-size: 0.95rem;

			strong {
				margin-right: 0.5rem;
				color: var(--font-color-heading, #1e293b);
			}

			:not(pre) > code {
				background-color: var(--neutral-200);
				color: var(--font-color-primary);
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
			}
		}
	}

	.info-banner {
		background-color: var(--info-color-light, #eff6ff);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		margin-top: 1rem;
		font-size: 0.95rem;

		a {
			color: var(--color-primary-600, #2563eb);
			font-weight: 600;
			text-decoration: none;

			&:hover {
				text-decoration: underline;
			}
		}
	}

	.guideline-list {
		margin-left: 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}

		:not(pre) > code {
			background-color: var(--neutral-200);
			color: var(--font-color-primary);
			padding: 0.2rem 0.4rem;
			border-radius: 4px;
			font-family: var(--font-family-mono, monospace);
			font-size: 0.9em;
		}
	}

	.comparison-table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 1rem;

		th, td {
			padding: 0.75rem 1rem;
			border: 1px solid var(--border-color-medium, #e2e8f0);
			text-align: left;
			font-size: 0.9rem;
		}

		th {
			background-color: var(--background-color-medium, #f8fafc);
			font-weight: 600;
			color: var(--font-color-heading, #1e293b);
		}

		td {
			color: var(--font-color-primary, #334155);
		}
	}
}
</style>
