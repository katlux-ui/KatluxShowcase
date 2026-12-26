<template lang="pug">
h1 useVirtualDataset Composable
p.api-description The #[code useVirtualDataset] composable is the unified high-performance virtualization bridge in #[code @katlux/toolkit]. It unites headless Katlux data providers (#[NuxtLink(to="/providers/classes/ADataProvider") ADataProvider]), DOM viewport windowing, row delivery caching, and off-screen encryption retention into a single compile-safe composable.

KTabs
	KTabItem(title="Overview & Architecture" :isOpen="true")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Why use useVirtualDataset?
				p Rendering large datasets (10,000 to 100,000+ items) in a browser UI requires coordinating multiple independent layers:
				ul
					li #[strong DOM Viewport Virtualization:] Only rendering visible rows (plus an overscan buffer) inside the scroll container, with #[code topSpacerHeight] and #[code bottomSpacerHeight] ensuring the scrollbar remains perfectly proportional to the full dataset.
					li #[strong Row Delivery Cache:] Rolling in-memory cache (#[code Map&lt;number, T&gt;]) that stores recently delivered rows to prevent re-querying or re-slicing when scrolling back and forth.
					li #[strong Asynchronous Page Slice Queueing:] Automatically coordinates missing chunk requests with request deduplication and stale out-of-view fetch cancellation/pruning so fast scrolling loads the currently visible window immediately when connected to a virtual server provider (#[code CAPIFlatServerDataProvider] with #[code isVirtual: true]).
					li #[strong Transparent Encryption Retention &amp; Eviction:] Synchronizes #[code deliveredRowsCache] and #[code deliveredIndexCache] with the bound provider's #[code encryption.decryptedCache] policy — evicting off-screen and previous-page decrypted rows by default (#[code decryptedCache: false]) or enforcing a bounded LRU cap (#[code maxDecryptedCacheSize], default #[code 5000]) when opted in.
					li #[strong Unified Selection Bridge:] Handles row selection, multi-select checkboxes, header select-all states, symmetric parent/child tree cascading with row-level indeterminate states, and unloaded server-side tree child propagation across both paginated and continuous virtual scrolling modes without selection crosstalk.
					li #[strong Keyboard Navigation:] Built-in ArrowUp, ArrowDown, PageUp, and PageDown handlers that navigate smoothly across virtual window boundaries.

			KPanel
				template(#header) Encrypted Row Eviction &amp; Selection Lifecycle
				p When #[code KDatatable], #[code KDataIterator], #[code KTree], or custom views bind an encrypted #[code ADataProvider] through #[code useVirtualDataset], component-level decrypted row retention in browser RAM is synchronized with #[NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions]:
				ul
					li #[strong Zero-Trust Default (#[code decryptedCache: false] or omitted):] Off-screen records stay encrypted in the provider until they enter the active page or viewport. On pagination switches, previous-page decrypted rows are evicted immediately from #[code deliveredRowsCache] and #[code deliveredIndexCache] (including while the next async page is loading). During virtual scrolling, rows that scroll outside the visible window plus overscan buffer are pruned from both caches and re-decrypted on demand when scrolled back into view. Disposing the component scope clears all cached decrypted rows.
					li #[strong Opt-In Bounded LRU Cache (#[code decryptedCache: true]):] Visited decrypted rows are retained across page switches and scroll windows up to #[code encryption.maxDecryptedCacheSize] (default #[code 5000]). Currently visible rows are refreshed on window shifts and protected from eviction even if #[code maxDecryptedCacheSize] is smaller than the active viewport; evicted pages are dropped from the loaded-page tracker so scrolling back reloads them cleanly.
					li #[strong Multi-Page &amp; Virtual Selection Interaction:] Row selection state (#[code selectedRows], #[code selectAll], #[code unselectedRows], #[code isRowSelected], #[code isRowIndeterminate]) continues to work accurately across page switches and virtual scroll windows without retaining unselected off-screen decrypted rows in #[code deliveredRowsCache]. Explicitly selected row objects remain tracked in #[code selectedRows] (or excluded in #[code unselectedRows] when #[code selectAll: true]) so selection badges and bulk actions remain consistent while unselected off-screen rows are evicted from component RAM.

			KPanel
				template(#header) Basic Usage
				CodeBlock(lang="typescript")
					pre(v-pre).
						import { CAPIFlatServerDataProvider } from '@katlux/providers'
						import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'

						// 1. Initialize server or client provider
						const provider = new CAPIFlatServerDataProvider({
						  url: '/api/v1/customers',
						  pageSize: 50,
						  isVirtual: true
						})

						const scrollContainer = ref&lt;HTMLElement | null&gt;(null)

						// 2. Initialize virtual dataset bridge
						const {
						  visibleRows,          // ComputedRef&lt;T[]&gt; - currently visible slice
						  topSpacerHeight,      // ComputedRef&lt;number&gt; - top padding height (px)
						  bottomSpacerHeight,   // ComputedRef&lt;number&gt; - bottom padding height (px)
						  startIndex,           // ComputedRef&lt;number&gt; - first visible index
						  endIndex,             // ComputedRef&lt;number&gt; - last visible index
						  selectedRows,         // Ref&lt;T[]&gt; - selected rows array
						  toggleSelection,      // (row) => void
						  toggleSelectAll,      // () => void
						  onScroll,             // Attach to container @scroll
						  scrollToIndex,        // (index) => void
						  loading               // Ref&lt;boolean&gt;
						} = useVirtualDataset({
						  provider,
						  itemHeight: 40,
						  viewportHeight: 500,
						  scrollContainerRef: scrollContainer
						})

	KTabItem(title="Preset Creation Recipe")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Using useVirtualDataset in Custom Presets
				p In Katlux preset development, preset components (such as #[code KDatatable] or #[code KDataIterator]) focus purely on DOM markup, CSS variables, and slot customization while their headless wrappers (or standalone custom views) delegate all data plumbing and scrolling math to #[code useVirtualDataset]:
				CodeBlock(lang="vue")
					pre(v-pre).
						&lt;!-- presets/my-brand/components/KDatatable/KDatatable.vue --&gt;
						&lt;template lang="pug"&gt;
						.my-brand-datatable(
						  :ref="containerRef"
						  @scroll="virtual.onScroll"
						  :style="{ maxHeight: `${viewportHeight}px`, overflowY: 'auto' }"
						)
						  table
						    thead
						      tr
						        th(v-if="multiSelect")
						          KCheckbox(:modelValue="virtual.selectAll.value" @update:modelValue="virtual.toggleSelectAll")
						        th(v-for="field in activeFields" :key="field")
						          slot(:name="`header-${field}`" :field="field")
						            | &#123;&#123; columnHeaders?.[field] || field &#125;&#125;
						    tbody
						      // Top spacer keeps scrollbar in sync
						      tr.spacer-top(v-if="virtualScroll &amp;&amp; virtual.topSpacerHeight.value &gt; 0")
						        td(:colspan="colSpan" :style="{ height: `${virtual.topSpacerHeight.value}px`, padding: 0 }")

						      // Visible rows window
						      tr(
						        v-for="(row, idx) in virtual.visibleRows.value"
						        :key="row[idKey] || (virtual.startIndex.value + idx)"
						        :class="{ 'is-selected': virtual.isRowSelected(row) }"
						      )
						        td(v-if="multiSelect")
						          KCheckbox(:modelValue="virtual.isRowSelected(row)" :indeterminate="virtual.isRowIndeterminate(row)" @update:modelValue="virtual.toggleRow(row)")
						        td(v-for="field in activeFields" :key="field")
						          slot(:name="`cell-${field}`" :row="row" :value="row[field]")
						            | &#123;&#123; row[field] &#125;&#125;

						      // Bottom spacer keeps scrollbar in sync
						      tr.spacer-bottom(v-if="virtualScroll &amp;&amp; virtual.bottomSpacerHeight.value &gt; 0")
						        td(:colspan="colSpan" :style="{ height: `${virtual.bottomSpacerHeight.value}px`, padding: 0 }")
						&lt;/template&gt;

						&lt;script setup lang="ts"&gt;
						import { ref, computed } from 'vue'
						import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'

						const props = withDefaults(defineProps&lt;{
						  dataProvider?: any
						  items?: any[]
						  visibleFields?: string[] | null
						  columnHeaders?: Record&lt;string, string&gt;
						  virtualScroll?: boolean
						  itemHeight?: number
						  viewportHeight?: number
						  multiSelect?: boolean
						  idKey?: string
						}&gt;(), {
						  virtualScroll: true,
						  itemHeight: 40,
						  viewportHeight: 500,
						  multiSelect: false,
						  idKey: 'id'
						})

						const containerRef = ref&lt;HTMLElement | null&gt;(null)

						const virtual = useVirtualDataset({
						  provider: () =&gt; props.dataProvider,
						  items: () =&gt; props.items,
						  itemHeight: () =&gt; props.itemHeight,
						  viewportHeight: () =&gt; props.viewportHeight,
						  virtualScroll: () =&gt; props.virtualScroll,
						  scrollContainerRef: containerRef,
						  idKey: props.idKey
						})

						const activeFields = computed(() =&gt; {
						  if (props.visibleFields) return props.visibleFields
						  const firstRow = virtual.visibleRows.value?.[0]
						  return firstRow ? Object.keys(firstRow) : []
						})

						const colSpan = computed(() =&gt; activeFields.value.length + (props.multiSelect ? 1 : 0))
						&lt;/script&gt;

	KTabItem(title="API Reference")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) Options Interface (IUseVirtualDatasetOptions)
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td provider
							td #[code ADataProvider | Ref | null]
							td #[code undefined]
							td Standalone Katlux data provider instance
						tr
							td items
							td #[code T[] | Ref&lt;T[]&gt; | null]
							td #[code undefined]
							td Static or local array of items (fallback if no provider given)
						tr
							td itemHeight
							td #[code number | Ref&lt;number&gt; | (() => number)]
							td #[code 40]
							td Fixed or dynamic row height in pixels
						tr
							td viewportHeight
							td #[code number | Ref&lt;number&gt; | (() => number)]
							td #[code 500]
							td Height of visible scroll container in pixels
						tr
							td buffer
							td #[code number | Ref&lt;number&gt;]
							td #[code 5]
							td Extra overscan rows rendered above and below viewport
						tr
							td virtualScroll
							td #[code boolean | Ref&lt;boolean&gt;]
							td #[code true]
							td Set to false to switch to regular pagination slicing
						tr
							td scrollContainerRef
							td #[code Ref&lt;HTMLElement | null&gt;]
							td #[code undefined]
							td Container element ref used for measuring scroll offset
						tr
							td idKey
							td #[code string]
							td #[code 'id']
							td Unique record identifier property name

			KPanel
				template(#header) Return Interface (IUseVirtualDatasetReturn)
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td visibleRows
							td #[code ComputedRef&lt;T[]&gt;]
							td Sliced array of records currently rendered in the viewport
						tr
							td totalCount
							td #[code ComputedRef&lt;number&gt;]
							td Total row count of dataset matching active filter
						tr
							td topSpacerHeight
							td #[code ComputedRef&lt;number&gt;]
							td Height (px) for top spacer element
						tr
							td bottomSpacerHeight
							td #[code ComputedRef&lt;number&gt;]
							td Height (px) for bottom spacer element
						tr
							td startIndex
							td #[code ComputedRef&lt;number&gt;]
							td Zero-based index of first visible row in full dataset
						tr
							td endIndex
							td #[code ComputedRef&lt;number&gt;]
							td Zero-based index of last visible row in full dataset
						tr
							td selectedRows
							td #[code Ref&lt;T[]&gt;]
							td Array of currently selected row objects
						tr
							td selectAll
							td #[code Ref&lt;boolean&gt;]
							td Header select-all boolean state
						tr
							td isRowSelected
							td #[code (row: T) => boolean]
							td Returns whether a row (or all of its loaded tree descendants) is selected
						tr
							td isRowIndeterminate
							td #[code (row: T) => boolean]
							td Returns true for tree parent rows when only a subset of children are selected or unloaded children remain
						tr
							td isIndeterminate
							td #[code ComputedRef&lt;boolean&gt;]
							td Header select-all indeterminate state (true on partial page/dataset selection or indeterminate tree rows)
						tr
							td toggleRow
							td #[code (row: T) => void]
							td Toggles row selection with symmetric tree parent/child cascading and unloaded server child propagation
						tr
							td toggleSelectAll
							td #[code () => void]
							td Toggles header select-all state
						tr
							td onScroll
							td #[code (event: Event) => void]
							td Event listener to bind to scroll container
						tr
							td scrollToIndex
							td #[code (index: number) => void]
							td Smoothly scrolls container to a specific row index
						tr
							td error
							td #[code Ref&lt;unknown&gt;]
							td Reactive error from the backing provider or failed virtual window fetches
						tr
							td retry
							td #[code () => Promise&lt;void&gt;]
							td Clears failed window pages and retries visible or active dataset loads
						tr
							td deliveredRowsCache
							td #[code ShallowRef&lt;Map&lt;unknown, T&gt;&gt;]
							td Delivered row cache; for encrypted providers with #[code decryptedCache: false] (default), evicts off-screen and previous-page rows on scroll/page switches while preserving selection tracking, and enforces an LRU cap aligned with #[code maxDecryptedCacheSize] (default 5000) when #[code decryptedCache: true]
						tr
							td invalidateCache
							td #[code () => void]
							td Evicts and resets the row delivery cache

h2 Related Documentation
ul
	li
		NuxtLink(to="/providers/composables/useDataProvider") useDataProvider Composable
		|  &mdash; Reactivity bridge for data providers.
	li
		NuxtLink(to="/presetting/starting/components") Adding Components to a Preset
		|  &mdash; Guide to building custom preset components with useVirtualDataset.
	li
		NuxtLink(to="/components/datatable") KDatatable Component
		|  &mdash; Canonical datatable utilizing useVirtualDataset.
</template>

<script setup lang="ts">
// Documentation page for useVirtualDataset composable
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
