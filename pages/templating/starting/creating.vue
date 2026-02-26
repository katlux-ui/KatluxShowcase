<template lang="pug">
.template-docs
	h1 Creating a New Template
	p KatluxToolkit's templating system allows you to create completely different visual styles for your components while maintaining the same logic. 

	h2 1. Create Your Template Directory
	p To create a new template (e.g., `modern`), create a subfolder in the root `templates/` directory of your project:
	pre
		code
			| / (root)
			| └── templates/
			|     └── modern/

	h2 2. Template Folder Structure
	p A KatluxToolkit template must follow a specific subfolder structure to be correctly recognized by the system and to maintain modularity:
	pre
		code
			| templates/modern/
			| ├── assets/             # Global template styles and themes
			| │   └── scss/
			| │       ├── css-variables.scss  # Your design tokens (colors, gaps, etc)
			| │       ├── index.scss          # Main entry point (includes all assets)
			| │       └── ...
			| └── components/         # Custom component implementations
			|     ├── KButton/
			|     │   └── KButton.vue
			|     ├── KTextbox/
			|     │   └── KTextbox.vue
			|     └── ...

	h2 3. Register Your Template
	p To make your template selectable in the application, register it in your `app.config.ts`.
	pre
		code.language-typescript
			| export default defineAppConfig({
			|   katluxToolkit: {
			|     templateList: [
			|       { name: 'Default', value: 'default' },
			|       { name: 'Modern Style', value: 'modern' }
			|     ],
			|     activeTemplate: 'default',
			|   },
			| })

	h2 4. Component Structure
	p Each component in your custom template must be placed inside the `components/` subfolder:
	pre
		code
			| templates/modern/components/
			| └── KButton/
			|     └── KButton.vue

	h2 5. Example Implementation
	p Here is a simplified example of what a custom component (`KButton.vue`) looks like. It receives pre-calculated logic from the global component.

	pre
		code.language-vue
			| &lt;template lang="pug"&gt;
			| button.KButton.modern-button(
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
			|   border-radius: var(--border-radius-md);
			|   padding: 12px 24px;
			|   background: var(--button-gradient-primary);
			|   color: var(--font-color-light);
			|   border: none;
			| }
			| &lt;/style&gt;

	.note
		p
			strong Tip: 
			| When starting a new template, you can copy component folders from the default toolkit into your `templates/your-theme/components/` folder and start customizing.
</template>

<script lang="ts" setup>
	definePageMeta({
	})
</script>
