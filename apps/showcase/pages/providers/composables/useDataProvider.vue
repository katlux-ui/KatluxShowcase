<template lang="pug">
h1 useDataProvider Composable
p.api-description The #[code useDataProvider] composable is the Vue 3 reactivity bridge for Katlux Data Providers. It connects any framework-agnostic #[NuxtLink(to="/providers/classes/ADataProvider") ADataProvider] instance to Vue's reactivity system (#[code ref], #[code shallowRef], #[code computed]), automatically managing lifecycle disposal, two-way store synchronization (Pinia), and SSR safety.

KTabs
	KTabItem(title="Overview & Architecture" :isOpen="true")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Why use useDataProvider?
				p Standalone Katlux data providers operate as headless, framework-agnostic TypeScript classes. Their internal datasets are explicitly marked with #[code markRaw()] (#[code __v_skip = true]) to prevent Vue's reactive proxy overhead on large datasets (50,000+ items).
				p #[code useDataProvider] provides:
				ul
					li #[strong Vue Reactivity Bridge:] Automatically extracts and mirrors provider state into idiomatic Vue refs (#[code pageData], #[code rowCount], #[code loading], #[code currentPage], #[code pageSize], #[code filter], #[code sortList]).
					li #[strong Reactive Version Tokens:] Exposes #[code stateVersion] and #[code filterSortVersion] counters that monotonically increment when data mutations, filter changes, or sorts occur, enabling computed properties to react efficiently without deep proxying.
					li #[strong SSR Lifecycle Safety:] Automatically subscribes to provider events and cleanly unbinds via #[code onScopeDispose()] upon component unmount, preventing memory leaks in server-side rendered applications.
					li #[strong Store & URL Synchronization:] Accepts external writable refs (e.g., from Pinia stores or URL query composables) with built-in recursion guards to prevent circular update loops.

			KPanel
				template(#header) Basic Usage
				CodeBlock(lang="typescript")
					pre(v-pre).
						import { CFlatClientDataProvider } from '@katlux/providers'
						import { useDataProvider } from '#toolkit/composables/useDataProvider'

						// 1. Initialize standalone provider
						const provider = new CFlatClientDataProvider({ pageSize: 10 })
						provider.setData([
						  { id: 1, name: 'Alpha', role: 'Admin' },
						  { id: 2, name: 'Beta', role: 'Editor' }
						])

						// 2. Bridge to Vue reactivity
						const {
						  pageData,        // ShallowRef&lt;T[]&gt; - current page records
						  rowCount,        // Ref&lt;number&gt; - total records matching query
						  loading,         // Ref&lt;boolean&gt; - loading indicator
						  currentPage,     // Ref&lt;number&gt; - active page
						  pageSize,        // Ref&lt;number&gt; - items per page
						  setFilter,       // (filter, immediate?) => Promise&lt;void&gt; | void
						  setSortList,     // (sortList, immediate?) => Promise&lt;void&gt; | void
						  setCurrentPage,  // (page: number) => void
						  refresh          // (hardRefresh?: boolean) => Promise&lt;void&gt;
						} = useDataProvider(provider)

	KTabItem(title="Pinia & Store Sync")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Tier 2: Two-Way Bidirectional Store Synchronization
				p You can connect an existing Pinia store or reactive state directly into #[code useDataProvider]. Changes in the store will update the provider, and provider mutations will write back to the store without infinite recursion:
				CodeBlock(lang="typescript")
					pre(v-pre).
						// stores/catalog.ts
						import { defineStore } from 'pinia'
						import { ref } from 'vue'
						import type { IDataFilter, IDataSort } from '@katlux/providers'

						export const useCatalogStore = defineStore('catalog', () => {
						  const currentPage = ref(1)
						  const pageSize = ref(20)
						  const filter = ref&lt;IDataFilter | null&gt;(null)
						  const sortList = ref&lt;IDataSort[]&gt;([])

						  return { currentPage, pageSize, filter, sortList }
						})

						// In your component (e.g. UserCatalog.vue):
						import { storeToRefs } from 'pinia'
						import { useCatalogStore } from '~/stores/catalog'
						import { useDataProvider } from '#toolkit/composables/useDataProvider'

						const store = useCatalogStore()
						const { currentPage, pageSize, filter, sortList } = storeToRefs(store)

						// Pass external refs in options:
						const { pageData, rowCount, loading } = useDataProvider(myProvider, {
						  currentPage,
						  pageSize,
						  filter,
						  sortList
						})

	KTabItem(title="API Reference")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Options Interface (IUseDataProviderOptions)
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td currentPage
							td #[code Ref&lt;number&gt; | WritableComputedRef&lt;number&gt;]
							td External reactive ref for bidirectional page synchronization
						tr
							td pageSize
							td #[code Ref&lt;number&gt; | WritableComputedRef&lt;number&gt;]
							td External reactive ref for bidirectional page size synchronization
						tr
							td filter
							td #[code Ref&lt;IDataFilter | null&gt;]
							td External reactive ref for bidirectional filter AST synchronization
						tr
							td sortList
							td #[code Ref&lt;IDataSort[]&gt;]
							td External reactive ref for bidirectional sorting synchronization

			KPanel
				template(#header) Return Interface (IUseDataProviderReturn)
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td pageData
							td #[code ShallowRef&lt;T[]&gt;]
							td Reactive array of rows on the currently active page
						tr
							td rowCount
							td #[code Ref&lt;number&gt;]
							td Total count of matching records across all pages (upper-bound estimate while #[code isRowCountApproximate] is true)
						tr
							td isRowCountApproximate
							td #[code Ref&lt;boolean&gt;]
							td True while a server provider with encrypted candidate verification has not yet exhausted the candidate stream
						tr
							td rowCountMeta
							td #[code Ref&lt;IRowCountMeta | null&gt;]
							td Structured accuracy bounds (#[code accuracy], #[code verifiedCount], #[code upperBound], #[code hasMore], #[code refillCapped], #[code refillPagesFetched]) consumed by #[code KPagination], #[code KDatatable], and #[code KDataIterator]
						tr
							td loading
							td #[code Ref&lt;boolean&gt;]
							td Indicates whether data is being fetched or processed
						tr
							td initialLoad
							td #[code Ref&lt;boolean&gt;]
							td True during the very first load lifecycle
						tr
							td error
							td #[code Ref&lt;any&gt;]
							td Holds last error thrown by provider or network
						tr
							td stateVersion
							td #[code Ref&lt;number&gt;]
							td Monotonically increasing version counter bridging markRaw providers into Vue computed effects
						tr
							td filterSortVersion
							td #[code Ref&lt;number&gt;]
							td Version counter updated strictly on filter or sorting changes
						tr
							td setFilter
							td #[code (filter: IDataFilter | null, immediate?: boolean) => void | Promise&lt;void&gt;]
							td Sets filter AST with optional debounce bypass
						tr
							td setSortList
							td #[code (sortList: IDataSort[], immediate?: boolean) => void | Promise&lt;void&gt;]
							td Sets sort configurations with optional debounce bypass
						tr
							td refresh
							td #[code (hardRefresh?: boolean) => Promise&lt;void&gt;]
							td Re-executes current query, optionally bypassing cache
						tr
							td getState / setState
							td #[code () => IDataProviderState&lt;T&gt;]
							td Snapshots or restores internal provider state

h2 Related Documentation
ul
	li
		NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset Composable
		|  &mdash; Viewport virtualization and dataset windowing bridge for large datasets.
	li
		NuxtLink(to="/providers/classes/ADataProvider") ADataProvider Abstract Class
		|  &mdash; Foundational data provider engine.
	li
		NuxtLink(to="/components/datatable") KDatatable Component
		|  &mdash; Full-featured table component that uses useDataProvider and useVirtualDataset under the hood.
</template>

<script setup lang="ts">
// Documentation page for useDataProvider composable
</script>

<style lang="scss" scoped>
.api-table {
	width: 100%;
	border-collapse: collapse;
	margin-top: 1rem;

	th, td {
		padding: var(--gap-sm, 0.5rem) var(--gap-md, 1rem);
		border-bottom: 1px solid var(--border-color-light, #e2e8f0);
		text-align: left;
	}

	th {
		background: var(--background-color-light, #f8fafc);
		font-weight: 600;
	}
}
</style>
