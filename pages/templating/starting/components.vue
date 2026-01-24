<template lang="pug">
.template-docs
	h1 Adding Components to a Template
	p Once you have created a template, you can start adding custom component implementations to it. NUIToolkit uses a dynamic resolution system that searches for components within your `templates/{templateName}/components/` folder.

	h2 1. Template Structure Checklist
	p Before adding components, ensure your template follows the standard structure:
	pre
		code
			| templates/modern/
			| ├── assets/             # Global assets (css, images)
			| └── components/         # Component overrides (Place them here!)
			|     └── UIButton/
			|         └── UIButton.vue

	h2 2. How to Add a Component
	p To add a component (e.g., `UIButton`) to your custom template, simply create its folder and file implementation inside the `components/` sub-directory:
	pre
		code
			| templates/modern/components/
			| └── UIButton/
			|     └── UIButton.vue

	h2 3. The Fallback Mechanism
	p One of the most powerful features of NUIToolkit is the fallback mechanism. You don't need to implement every single component for every template.
	
	.important
		p
			strong Important: 
			| If a component is missing in your active template, NUIToolkit will automatically fall back to the default component implementation.

	p This allows you to:
	ul
		li Incrementally build your template.
		li Only override the components that need a different visual style.
		li Ensure your application always works even if a template is incomplete.

	h2 4. Component Resolution Example
	p When you use a global component like `UIButton` while the active template is set to `modern`:
	ol
		li The system looks in: `templates/modern/components/UIButton/UIButton.vue`.
		li If found, it renders that component.
		li If NOT found, it falls back to the default toolkit implementation.

	h2 5. Defining Props and Models
	p When creating a component in your template, you must define the `props` and `models` it receives. These are passed down from the global component. 
	
	.note
		p
			strong Tip: 
			| Use Vue 3.5's `defineModel` for two-way bindings (like selection state) and `defineProps` for data passed down from the logic layer.

	h3 Advanced Example: Modern Datatable
	p For complex components like `UIDatatable`, you often need to handle selection states and large data objects. 
	p In `templates/modern/components/UIDatatable/UIDatatable.vue`:
	pre
		code.language-vue
			| &lt;script setup lang="ts"&gt;
			| // 1. Define models for two-way binding (e.g., selection)
			| const selectedRows = defineModel&lt;any[]&gt;('selectedRows', { default: [] })
			| const selectAll = defineModel&lt;boolean&gt;('selectAll', { default: false })
			|
			| // 2. Define props for data and actions
			| defineProps&lt;{
			|   dataProvider: any
			|   visibleFields: Array&lt;string&gt; | null
			|   rowActions: Array&lt;any&gt;
			|   bulkActions: Array&lt;any&gt;
			| }&gt;()
			| &lt;/script&gt;
			|
			| &lt;template lang="pug"&gt;
			| .modern-datatable
			|   table
			|     thead
			|       tr
			|         th: UICheckbox(v-model="selectAll")
			|         th(v-for="field in visibleFields") &#123;&#123; field &#125;&#125;
			|     tbody
			|       tr(v-for="row in dataProvider.pageData.value")
			|         td: UICheckbox(:value="row" v-model="selectedRows")
			|         td(v-for="field in visibleFields") &#123;&#123; row[field] &#125;&#125;
			| &lt;/template&gt;

	h3 Simplest Example: Modern Button
	p In `templates/modern/components/UIButton/UIButton.vue`:
	pre
		code.language-vue
			| &lt;template lang="pug"&gt;
			| button.UIButton.modern-style(
			|   @click="onClick" 
			|   :class="buttonClasses"
			| )
			|   slot
			| &lt;/template&gt;
			|
			| &lt;script setup lang="ts"&gt;
			| defineProps(['buttonClasses', 'onClick'])
			| &lt;/script&gt;
			|
			| &lt;style scoped&gt;
			| .modern-style {
			|   border-radius: var(--border-radius-xl);
			|   transition: transform 0.2s;
			| }
			| &lt;/style&gt;
</template>

<script lang="ts" setup>
	definePageMeta({
	})
</script>
