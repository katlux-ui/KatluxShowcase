<template lang="pug">
.template-docs
	h1 Creating a New Template
	p NUIToolkit's templating system allows you to create completely different visual styles for your components while maintaining the same logic. 

	h2 1. Create Your Template Directory
	p To create a new template (e.g., `modern`), create a subfolder in the root `templates/` directory of your project:
	pre
		code
			| / (root)
			| └── templates/
			|     └── modern/

	h2 3. Register Your Template
	p To make your template selectable in the application, register it in your `app.config.ts`.
	pre
		code.language-typescript
			| export default defineAppConfig({
			|   nuitoolkit: {
			|     templateList: [
			|       { name: 'Default', value: 'default' },
			|       { name: 'Modern Style', value: 'modern' }
			|     ],
			|     activeTemplate: 'default',
			|   },
			| })

	h2 4. Component Structure
	p Each component in your custom template must follow this structure:
	pre
		code
			| templates/modern/
			| └── UIButton/
			|     └── UIButton.vue

	h2 5. Example Implementation
	p Here is a simplified example of what a custom component (`UIButton.vue`) looks like in your template folder. It receives pre-calculated logic from the global component.

	pre
		code.language-vue
			| &lt;template lang="pug"&gt;
			| button.UIButton.modern-button(
			|   @click="onClick" 
			|   :class="buttonClasses" 
			|   :disabled="isDisabled"
			| )
			|   slot
			| &lt;/template&gt;
			|
			| &lt;script lang="ts" setup&gt;
			| defineProps&lt;{
			|   isDisabled: boolean
			|   buttonClasses: any
			|   onClick: () => void
			| }&gt;()
			| &lt;/script&gt;
			|
			| &lt;style scoped&gt;
			| .modern-button {
			|   border-radius: 12px;
			|   padding: 12px 24px;
			|   background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
			|   color: white;
			|   border: none;
			| }
			| &lt;/style&gt;

	.note
		p
			strong Tip: 
			| When starting a new template, you can copy component folders from an existing template into your root `templates/your-theme/` folder and start customizing.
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
.template-docs .note {
	background: #e7f3ff;
	border-left: 4px solid #2196f3;
	padding: 1rem;
	margin-top: 2rem;
}
</style>
