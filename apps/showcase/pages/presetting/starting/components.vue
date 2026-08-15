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

	h3 Advanced Component Example: KDatatable
	p In `presets/my-brand/components/KDatatable/KDatatable.vue`:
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

			&lt;script setup lang="ts"&gt;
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
