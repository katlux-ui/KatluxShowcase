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

	h3 Advanced Component Example: KDatatable (Virtual Dataset Bridge)
	p In Katlux, data-driven preset components (such as #[code KDatatable] and #[code KDataIterator]) use the #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset] composable. This provides automatic DOM viewport windowing, row delivery caching, selection state, and observer reactivity in under 50 lines of code without copying raw virtualization math:
	p In `presets/my-brand/components/KDatatable/KDatatable.vue`:
	CodeBlock(lang="vue")
		pre(v-pre).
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
			          slot(:name="`header-\${field}`" :field="field")
			            | &#123;&#123; columnHeaders?.[field] || field &#125;&#125;
			    tbody
			      // 1. Top spacer balances scrollbar height
			      tr.spacer-top(v-if="virtualScroll &amp;&amp; virtual.topSpacerHeight.value &gt; 0")
			        td(:colspan="colSpan" :style="{ height: `${virtual.topSpacerHeight.value}px`, padding: 0 }")

			      // 2. Visible window rows
			      tr(
			        v-for="(row, idx) in virtual.visibleRows.value"
			        :key="row[idKey] || (virtual.startIndex.value + idx)"
			        :class="{ 'is-selected': virtual.isRowSelected(row) }"
			      )
			        td(v-if="multiSelect")
			          KCheckbox(:modelValue="virtual.isRowSelected(row)" @update:modelValue="virtual.toggleSelection(row)")
			        td(v-for="field in activeFields" :key="field")
			          slot(:name="`cell-\${field}`" :row="row" :value="row[field]")
			            | &#123;&#123; row[field] &#125;&#125;

			      // 3. Bottom spacer balances scrollbar height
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

			// useVirtualDataset handles viewport windowing, row delivery caching, selection, and reactivity:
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
