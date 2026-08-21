<template lang="pug">
.preset-docs
	h1 Creating a New Preset
	p KatluxToolkit's preset system allows you to create completely different visual styles for your components while maintaining the same logic. 

	h2 1. Create Your Preset Directory
	p To create a new custom local preset (e.g., `my-brand`), create a subfolder in `presets/` (or `app/presets/`) at the root of your project. `@katlux/toolkit` automatically discovers custom presets in these directories.
	CodeBlock(lang="text")
		pre.
			/ (root)
			└── presets/
			    └── my-brand/

	h2 2. Preset Folder Structure
	p A Katlux custom preset can define token variables and optional component overrides:
	CodeBlock(lang="text")
		pre.
			presets/my-brand/
			├── assets/                     # Global preset styles and themes
			│   └── css-variables.css       # Automatically discovered & injected CSS design tokens
			└── components/                 # Custom component overrides
			    ├── KButton/
			    │   └── KButton.vue
			    ├── KTextbox/
			    │   └── KTextbox.vue
			    └── ...

	h2 3. Register Your Preset
	p To make your preset selectable in the application, register it in your `app.config.ts`.
	CodeBlock(lang="typescript")
		pre.
			export default defineAppConfig({
			  katluxToolkit: {
			    presetList: [
			      { name: 'Default', value: 'default' },
			      { name: 'Modern Style', value: 'modern' }
			    ],
			    activePreset: 'default',
			  },
			})

	h2 4. CSS Variables & Design Tokens
	p Custom presets rely on CSS Custom Properties to provide theme colors, typography, gaps, and component styling. Define your design tokens in `presets/{presetName}/assets/css-variables.css` under the `[data-preset~="{presetName}"]` root selector.
	p
		| To explore the full list of supported design tokens and how to override them, visit the 
		NuxtLink(to="/presetting/styling/tokens") Full CSS Variable & Design Tokens Documentation
		| .

	CodeBlock(lang="css")
		pre.
			/* presets/my-brand/assets/css-variables.css */
			[data-preset~="my-brand"] {
			  --primary-500: #6366f1;
			  --background-color: #0f172a;
			  --font-color-primary: #f8fafc;
			  --border-radius-md: 8px;
			}

	blockquote.note
		strong Best Practice:
		| Always use space-separated attribute selectors (e.g. #[code [data-preset~="my-brand"]]) rather than substring matching (#[code *=]). Avoid applying #[code !important] to theme rules, as it prevents smooth dynamic switching between multiple active presets.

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

	h3 Advanced Example: KDatatable
	p Advanced components handle complex data structures, two-way model bindings (`defineModel`), dynamic slot forwarding, and internal actions:

	CodeBlock(lang="vue")
		pre(v-pre).
			&lt;template lang="pug"&gt;
			.my-brand-datatable
			  table
			    thead
			      tr
			        th(v-if="multiSelect")
			          KCheckbox(v-model="selectAll")
			        th(v-for="field in activeFields" :key="field")
			          slot(:name="`header-\${field}`" :field="field")
			            | &#123;&#123; columnHeaders?.[field] || field &#125;&#125;
			    tbody
			      tr(v-for="row in dataProvider?.pageData?.value" :key="row[idKey]")
			        td(v-if="multiSelect")
			          KCheckbox(:value="row" v-model="selectedRows")
			        td(v-for="field in activeFields" :key="field")
			          slot(:name="`cell-\${field}`" :row="row" :value="row[field]")
			            | &#123;&#123; row[field] &#125;&#125;
			&lt;/template&gt;

			&lt;script lang="ts" setup&gt;
			import { computed } from 'vue'

			const selectedRows = defineModel&lt;any[]&gt;('selectedRows', { default: () =&gt; [] })
			const selectAll = defineModel&lt;boolean&gt;('selectAll', { default: false })

			const props = withDefaults(defineProps&lt;{
			  dataProvider: any
			  visibleFields?: string[] | null
			  columnHeaders?: Record&lt;string, string&gt;
			  multiSelect?: boolean
			  idKey?: string
			}&gt;(), {
			  visibleFields: null,
			  columnHeaders: () =&gt; ({}),
			  multiSelect: false,
			  idKey: 'id'
			})

			const activeFields = computed(() =&gt; {
			  if (props.visibleFields) return props.visibleFields
			  const firstRow = props.dataProvider?.pageData?.value?.[0]
			  return firstRow ? Object.keys(firstRow) : []
			})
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
