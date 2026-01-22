<template lang="pug">
.template-docs
	h1 Adding Components to a Template
	p Once you have created a template, you can start adding custom component implementations to it. NUIToolkit uses a dynamic resolution system that searches for components within your root `templates/` folder.

	h2 1. How to Add a Component
	p To add a component (e.g., `UIButton`) to your custom template (e.g., `modern`), create the following file structure in the root of your project:
	pre
		code
			| templates/modern/
			| └── UIButton/
			|     └── UIButton.vue

	h2 2. The Fallback Mechanism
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

	h2 3. Component Resolution Example
	p When you use a global component like `UIButton` while the active template is set to `modern`:
	ol
		li The system looks in the root folder for: `templates/modern/UIButton/UIButton.vue`.
		li If found, it renders that component.
		li If NOT found, it falls back to the default implementation.

	h2 4. Defining Props and Models
	p When creating a component in your template, you must define the `props` and `models` it receives. These are passed down from the global component. 
	
	.note
		p
			strong Tip: 
			| Use Vue 3.5's `defineModel` for two-way bindings (like selection state) and `defineProps` for data passed down from the logic layer.

	h3 Advanced Example: Modern Datatable
	p For complex components like `UIDatatable`, you often need to handle selection states and large data objects. 
	p In `templates/modern/UIDatatable/UIDatatable.vue`:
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
	p In `templates/modern/UIButton/UIButton.vue`:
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
			|   border-radius: 20px;
			|   transition: transform 0.2s;
			| }
			| &lt;/style&gt;
</template>

<script lang="ts" setup>
	definePageMeta({
		layout: 'templates'
	})
</script>

<style scoped>
.template-docs h2 {
	margin-top: 2rem;
	border-bottom: 1px solid #eee;
	padding-bottom: 0.5rem;
}
.template-docs pre {
	background: #f4f4f4;
	padding: 1rem;
	border-radius: 8px;
	overflow-x: auto;
	margin: 1rem 0;
}
.template-docs .important {
	background: #fff4e5;
	border-left: 4px solid #ffa000;
	padding: 1rem;
	margin-top: 1rem;
	margin-bottom: 1rem;
}
.template-docs ul, .template-docs ol {
	margin: 1rem 0;
	padding-left: 1.5rem;
}
.template-docs li {
	margin-bottom: 0.5rem;
}
</style>
