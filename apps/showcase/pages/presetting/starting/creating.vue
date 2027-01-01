<template lang="pug">
.preset-docs
	h1 Creating a New Preset
	p KatluxToolkit's preset system allows you to create completely different visual styles for your components while maintaining the same underlying logic.

	blockquote.note
		strong Unified Architecture: 
		| Katlux does #[strong not] differentiate between "Token Presets" and "Structural Template Presets". Any preset can be #[strong token-only] (e.g. only defining CSS variables in #[code assets/css-variables.scss] without overriding any component templates, like #[code @katlux/preset-dark]), or it can optionally provide component overrides. All presets follow the exact same architecture and cascading resolution.

	h2 1. Scaffold Your Preset with the Katlux CLI
	p The easiest way to create a custom preset is using the official toolkit CLI scaffolding command:
	CodeBlock(lang="bash")
		pre.
			# Scaffolding based on an existing preset (e.g. 'modern'):
			npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern

			# Scaffolding without a base preset (falls back directly to 'default'):
			npx @katlux/toolkit@alpha create-preset cyber-brand

	blockquote.warning
		strong Zero-Copy Fallback Architecture:
		| When a preset is based on another preset (e.g. #[code --base=modern]), #[strong do not copy any files or components from the base preset]. In Katlux, inheritance is handled dynamically through #[code activePreset] in #[code createKatlux()] (Vue 3) or #[code app.config.ts] (Nuxt 3). Any component or token not defined in your custom preset will automatically fall back to the base preset, and then to #[code default].

	h2 2. Preset Folder Structure
	p Custom presets reside in #[code presets/{presetName}/] (or #[code src/presets/{presetName}/] in Vite, #[code app/presets/{presetName}/] in Nuxt). Both #[code katlux()] and the Nuxt module auto-discover them. The scaffolding command generates an empty #[code components/] directory and an #[code assets/css-variables.scss] file containing the entire design token catalog:
	CodeBlock(lang="text")
		pre.
			presets/cyber-brand/
			├── assets/
			│   └── css-variables.scss      # All design tokens pre-pasted in comments
			└── components/                 # Empty scaffolding folder for custom component overrides

	h2 3. Register & Activate Your Preset
	p Pass the same #[code katluxToolkit] configuration to #[code createKatlux()] (Vue 3) or #[code defineAppConfig()] (Nuxt 3) based on whether you specified a base preset:

	h3 A. When Based on Another Preset (Multi-Preset Cascade)
	p Use a multi-preset array. The leftmost preset takes highest priority and overrides the base preset:
	KTabs
		KTabItem(title="Vue 3 (Vite)" :isOpen="true")
			CodeBlock(lang="typescript")
				pre.
					// src/main.ts
					app.use(createKatlux({
					  katluxToolkit: {
					    presetList: [
					      { name: 'Default', value: 'default' },
					      { name: 'Modern', value: 'modern' },
					      { name: 'Cyber Brand', value: ['cyber-brand', 'modern'] }
					    ],
					    activePreset: ['cyber-brand', 'modern'],
					  },
					  presets: [modern()],
					}))
		KTabItem(title="Nuxt 3")
			CodeBlock(lang="typescript")
				pre.
					// app.config.ts
					export default defineAppConfig({
					  katluxToolkit: {
					    presetList: [
					      { name: 'Default', value: 'default' },
					      { name: 'Modern', value: 'modern' },
					      { name: 'Cyber Brand', value: ['cyber-brand', 'modern'] }
					    ],
					    // Multi-preset configuration: cyber-brand overrides modern, then falls back to default
					    activePreset: ['cyber-brand', 'modern'],
					  },
					})

	h3 B. When No Base Preset is Provided (Direct Default Fallback)
	p Use a single preset string. Any token or component not defined in your preset automatically falls back directly to the built-in #[code default] preset:
	KTabs
		KTabItem(title="Vue 3 (Vite)" :isOpen="true")
			CodeBlock(lang="typescript")
				pre.
					// src/main.ts
					app.use(createKatlux({
					  katluxToolkit: {
					    presetList: [
					      { name: 'Default', value: 'default' },
					      { name: 'Cyber Brand', value: 'cyber-brand' }
					    ],
					    activePreset: 'cyber-brand',
					  },
					}))
		KTabItem(title="Nuxt 3")
			CodeBlock(lang="typescript")
				pre.
					// app.config.ts
					export default defineAppConfig({
					  katluxToolkit: {
					    presetList: [
					      { name: 'Default', value: 'default' },
					      { name: 'Cyber Brand', value: 'cyber-brand' }
					    ],
					    // Single preset: falls back directly to 'default'
					    activePreset: 'cyber-brand',
					  },
					})

	h2 4. CSS Variables & Design Tokens
	p When you scaffold a preset, #[code assets/css-variables.scss] is pre-populated with #[strong all Katlux design tokens in commented-out format] organized into 22 categories (primary colors, neutral palette, semantic status colors, typography, buttons, inputs, checkboxes, tables, panels, overlays, and layout dimensions).
	p Developers can simply uncomment any token and provide a new value without needing to search external documentation.
	p
		| To explore all tokens in detail, visit the 
		NuxtLink(to="/presetting/styling/tokens") Full CSS Variable & Design Tokens Documentation
		| .

	CodeBlock(lang="scss")
		pre.
			/* presets/cyber-brand/assets/css-variables.scss */
			[data-preset~="cyber-brand"] {
			  // Uncomment and change any token:
			  --primary-500: #6366f1;
			  --background-color: #0f172a;
			  --font-color-primary: #f8fafc;
			  --border-radius-md: 8px;
			  // --button-bg-primary: #6366f1;
			  // --input-border-radius: 6px;
			}

	blockquote.note
		strong Best Practice:
		| Always use space-separated attribute selectors (e.g. #[code [data-preset~="cyber-brand"]]) rather than substring matching (#[code *=]). Avoid applying #[code !important] to theme rules, as it prevents smooth dynamic switching between active presets.

	h2 5. Creating Custom Preset Components
	p To override a component in your preset, create a Vue 3 SFC at `presets/{presetName}/components/{ComponentName}/{ComponentName}.vue`. 

	h3 Basic Example: KButton
	p A basic component receives props from the logic layer and renders styled markup with slots:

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

			&lt;script lang="ts" setup&gt;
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
			  transition: transform 0.2s ease;
			}
			&lt;/style&gt;

	h3 Advanced Example: KDatatable (Virtual Dataset Bridge)
	p When overriding data-intensive components in a preset (such as #[code KDatatable] and #[code KDataIterator]), never copy-paste raw virtual scrolling math or slice caching logic. #[code KDatatable] and #[code KDataIterator] delegate #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset] to their headless wrappers via #[code templateProps], while custom standalone virtual views consume #[code useVirtualDataset] from #[code #toolkit/composables/useVirtualDataset]. It provides automatic DOM viewport windowing, row delivery caching, selection state, and observer reactivity in under 50 lines:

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
</template>

<script lang="ts" setup>
definePageMeta({})
</script>
