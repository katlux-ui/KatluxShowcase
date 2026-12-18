<template lang="pug">
.preset-docs
	h1 Adding Components to a Preset
	p Once you have created a preset, you can start adding custom component implementations to it. KatluxToolkit uses a dynamic resolution system that searches for components within your `presets/{presetName}/components/` folder.

	h2 1. Preset Structure Checklist
	p Before adding components, ensure your preset follows the standard structure:
	CodeBlock(lang="text")
		pre.
			presets/my-brand/
			├── assets/                     # CSS design tokens (css-variables.css)
			└── components/                 # Component overrides
			    └── KButton/
			        └── KButton.vue

	h2 2. CSS Variables & Styling Reference
	p When styling custom components, always use semantic CSS variables instead of hardcoded values.
	p
		| For full token list and styling options, see the 
		NuxtLink(to="/presetting/styling/tokens") Styling & CSS Variables Documentation
		| .

	h2 3. How to Create a Preset Component
	p Create a folder with the component's exact name inside `presets/{presetName}/components/{ComponentName}/{ComponentName}.vue`. 

	h2 4. The Fallback Mechanism
	p One of the most powerful features of Katlux is the fallback mechanism. You don't need to implement every single component for every preset.
	
	.important
		p
			strong Important: 
			| If a component is missing in your active preset, Katlux will automatically fall back to the next preset in your priority stack (and ultimately to the built-in default preset).

	h2 5. Example Implementations

	h3 Basic Component Example: KButton
	p In `presets/my-brand/components/KButton/KButton.vue`:
	CodeBlock(lang="vue")
		pre(v-pre).
			&lt;template lang="pug"&gt;
			button.KButton.my-brand-button(
			  @click="onClick" 
			  :class="buttonClasses"
			  :disabled="isDisabled"
			)
			  slot
			&lt;/template&gt;

			&lt;script setup lang="ts"&gt;
			defineProps&lt;{
			  isDisabled?: boolean
			  buttonClasses?: any
			  onClick?: (e: MouseEvent) =&gt; void
			}&gt;()
			&lt;/script&gt;

			&lt;style lang="scss" scoped&gt;
			.my-brand-button {
			  border-radius: var(--border-radius-md);
			  padding: var(--gap-sm) var(--gap-md);
			  background: var(--primary-500);
			  color: var(--font-color-primary);
			  border: none;
			}
			&lt;/style&gt;

	h3 Advanced Component Example: KDatatable (Presentational Preset Contract)
	p In Katlux, #[code KDatatable] and #[code KDataIterator] delegate virtual windowing, row delivery caching, selection, and controlled pagination to #[code useKDatatableLogic] and #[code useKDataIteratorLogic] in their headless wrappers, passing state and command handlers via #[code templateProps]. Preset overrides stay purely presentational with zero duplicated virtualization math (for standalone custom lists or grids, use #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset]):
	p In `presets/my-brand/components/KDatatable/KDatatable.vue`:
	CodeBlock(lang="vue")
		pre(v-pre).
			&lt;template lang="pug"&gt;
			.my-brand-datatable(
			  :ref="props.bindContainerRef"
			  @scroll="props.virtualScroll ? props.onScroll($event) : undefined"
			  :style="props.virtualScroll ? { ...props.containerCssVars, maxHeight: `${props.viewportHeight}px`, overflowY: 'auto' } : undefined"
			)
			  table
			    thead
			      tr
			        th(v-if="props.bulkActions?.length")
			          KCheckbox(:modelValue="props.isAllSelected" :indeterminate="props.isIndeterminate" @update:modelValue="props.handleSelectAll")
			        th(v-for="field in props.visibleFields || props.dpFields" :key="field")
			          slot(:name="`header-\${field}`" :field="field")
			            | &#123;&#123; props.columnHeaders?.[field] || field &#125;&#125;
			    tbody
			      // 1. Top spacer balances scrollbar height
			      tr.spacer-top(v-if="props.virtualScroll &amp;&amp; props.topSpacerHeight &gt; 0")
			        td(:colspan="colSpan" :style="{ height: `${props.topSpacerHeight}px`, padding: 0 }")

			      // 2. Visible window rows
			      tr(
			        v-for="(row, idx) in props.displayRows"
			        :key="props.getRowKey(row, idx)"
			        :class="{ 'is-selected': props.isRowSelected(row) }"
			      )
			        td(v-if="props.bulkActions?.length")
			          KCheckbox(:modelValue="props.isRowSelected(row)" :indeterminate="props.isRowIndeterminate(row)" @update:modelValue="props.toggleRow(row)")
			        td(v-for="field in props.visibleFields || props.dpFields" :key="field")
			          slot(:name="`cell-\${field}`" :row="row" :value="row[field]")
			            | &#123;&#123; row[field] &#125;&#125;

			      // 3. Bottom spacer balances scrollbar height
			      tr.spacer-bottom(v-if="props.virtualScroll &amp;&amp; props.bottomSpacerHeight &gt; 0")
			        td(:colspan="colSpan" :style="{ height: `${props.bottomSpacerHeight}px`, padding: 0 }")
			  KPagination(
			    v-if="!props.virtualScroll"
			    :currentPage="props.currentPage"
			    :pageSize="props.effectivePageSize"
			    :totalItems="props.dpRowCount"
			    :urlPageParam="props.urlPageParam"
			    @update:currentPage="props.setCurrentPage"
			    @update:pageSize="props.setPageSize"
			  )
			&lt;/template&gt;

			&lt;script setup lang="ts"&gt;
			import { computed } from 'vue'
			import type { ADataProvider, IKDatatableAction, TDataRow } from '@katlux/providers'

			const props = withDefaults(defineProps&lt;{
			  dataProvider: ADataProvider
			  visibleFields?: string[] | null
			  bulkActions?: IKDatatableAction[]
			  columnHeaders?: Record&lt;string, string&gt;
			  virtualScroll?: boolean
			  viewportHeight?: number
			  urlPageParam?: string
			  currentPage?: number
			  effectivePageSize?: number
			  dpRowCount?: number
			  dpFields?: string[]
			  displayRows?: TDataRow[]
			  topSpacerHeight?: number
			  bottomSpacerHeight?: number
			  containerCssVars?: Record&lt;string, string&gt;
			  getRowKey?: (row: TDataRow | object | string | number, index: number) =&gt; string | number
			  isRowSelected?: (row: TDataRow | object | string | number) =&gt; boolean
			  isRowIndeterminate?: (row: TDataRow | object | string | number) =&gt; boolean
			  isAllSelected?: boolean
			  isIndeterminate?: boolean
			  handleSelectAll?: () =&gt; void
			  toggleRow?: (row: TDataRow | object | string | number) =&gt; void
			  bindContainerRef?: (el: unknown) =&gt; void
			  onScroll?: (e: Event | UIEvent) =&gt; void
			  setCurrentPage?: (page: number) =&gt; void
			  setPageSize?: (size: number) =&gt; void
			}&gt;(), {
			  visibleFields: null,
			  bulkActions: () =&gt; [],
			  virtualScroll: false,
			  viewportHeight: 500,
			  currentPage: 1,
			  effectivePageSize: 10,
			  dpRowCount: 0,
			  dpFields: () =&gt; [],
			  displayRows: () =&gt; [],
			  topSpacerHeight: 0,
			  bottomSpacerHeight: 0,
			  containerCssVars: () =&gt; ({}),
			  getRowKey: (_row: TDataRow | object | string | number, index: number) =&gt; index,
			  isRowSelected: () =&gt; false,
			  isRowIndeterminate: () =&gt; false,
			  isAllSelected: false,
			  isIndeterminate: false,
			  handleSelectAll: () =&gt; {},
			  toggleRow: () =&gt; {},
			  bindContainerRef: () =&gt; {},
			  onScroll: () =&gt; {},
			  setCurrentPage: () =&gt; {},
			  setPageSize: () =&gt; {}
			})

			const colSpan = computed(() =&gt; (props.visibleFields || props.dpFields || []).length + (props.bulkActions?.length ? 1 : 0))
			&lt;/script&gt;

			&lt;style lang="scss" scoped&gt;
			.my-brand-datatable {
			  table {
			    width: 100%;
			    border-collapse: collapse;
			    th, td {
			      padding: var(--gap-sm) var(--gap-md);
			      border-bottom: 1px solid var(--border-color-light);
			    }
			  }
			}
			&lt;/style&gt;

	h2 6. Layout Presets & Dynamic Slot Forwarding (KLayout)
	p Katlux provides `KLayout` as a universal application shell. In addition to the standard semantic slots (`#header`, `#aside`, `#main`, `#footer`), `KLayout` features **dynamic slot forwarding**. Any slot you pass to `KLayout` is automatically forwarded directly to your preset's `KLayout.vue`:

	h3 Adding Custom Slots to a Preset KLayout
	p In your preset `presets/my-brand/components/KLayout/KLayout.vue`:
	CodeBlock(lang="vue")
		pre(v-pre).
			&lt;template lang="pug"&gt;
			.my-brand-layout
			  header.brand-header(v-if="$slots.header")
			    slot(name="header")
			  nav.brand-toolbar(v-if="$slots.toolbar")
			    slot(name="toolbar")
			  .brand-body
			    aside(v-if="$slots.aside")
			      slot(name="aside")
			    main
			      slot(name="main")
			        slot
			    aside.drawer(v-if="$slots['right-drawer']")
			      slot(name="right-drawer")
			  footer(v-if="$slots.footer")
			    slot(name="footer")
			  .brand-statusbar(v-if="$slots.statusbar")
			    slot(name="statusbar")
			&lt;/template&gt;

	h3 Switching Structural Subcomponents Inside KLayout
	p If your project or tenant requires radically different layout shells (e.g. Standard, Complex Dashboard, Fullscreen Canvas), you can create modular subcomponents in your preset and switch between them dynamically inside `KLayout.vue`:
	CodeBlock(lang="vue")
		pre(v-pre).
			&lt;script setup lang="ts"&gt;
			import { computed } from 'vue'
			import { useRoute } from '#app'
			import LayoutStandard from './structures/LayoutStandard.vue'
			import LayoutDashboard from './structures/LayoutDashboard.vue'
			import LayoutCanvas from './structures/LayoutCanvas.vue'

			const props = defineProps&lt;{ structure?: string }&gt;()
			const route = useRoute()

			const activeLayout = computed(() =&gt; {
			  const mode = props.structure || route.meta.layoutStructure
			  if (mode === 'dashboard') return LayoutDashboard
			  if (mode === 'canvas') return LayoutCanvas
			  return LayoutStandard
			})
			&lt;/script&gt;

			&lt;template&gt;
			  &lt;component :is="activeLayout"&gt;
			    &lt;template v-for="(_, slot) in $slots" #[slot]="scope"&gt;
			      &lt;slot :name="slot" v-bind="scope" /&gt;
			    &lt;/template&gt;
			  &lt;/component&gt;
			&lt;/template&gt;

	h2 7. Architectural Note: Structural Preset Swapping and Slot State Reset
	.important
		p
			strong Component Unmounting Behavior: 
			| In Vue 3, when a parent container component is swapped via dynamic 
			code :is="presetComponent"
			|  (which occurs when switching to a preset that overrides structural components like 
			code KLayout
			| , 
			code KPanel
			| , or 
			code KGrid
			| ), Vue unmounts the previous template subtree and mounts the new template.
		p
			strong State Persistence in Applications: 
			| Slotted children inside the swapped component will be remounted. Consequently, any local ephemeral component state (such as local 
			code ref()
			|  variables, open/closed tab indices, or datatable row selections) will reset to their initial values.
		p
			strong Recommendation: 
			| If an application requires state to persist across preset switches, that state must be stored in an external state management store such as 
			strong Pinia
			|  or Nuxt's 
			code useState()
			|  rather than inside local component refs.
</template>

<script lang="ts" setup>
definePageMeta({})
</script>
