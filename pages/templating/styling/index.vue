<template lang="pug">
.template-docs
	h1 Styling and Theming
	p KatluxToolkit uses CSS Custom Properties (CSS variables) for modern, dynamic theming. This allows you to switch templates at runtime without reloading the page.

	h2 1. How Variables Work
	p Variables are defined in `assets/scss/css-variables.scss` within each template folder. They are scoped using a `data-template` attribute on the root element.

	pre
		code.language-scss
			| // templates/modern/assets/scss/css-variables.scss
			| [data-template="modern"] {
			|   --primary-500: #8b5cf6;
			|   --background-color: #ffffff;
			|   // ... other tokens
			| }

	h2 2. Writing Variables
	p When creating styles for your components, always use the `var(--variable-name)` syntax instead of hardcoded colors or SCSS variables. This ensures your component automatically adapts when the template changes.

	pre
		code.language-scss
			| .my-custom-element {
			|   background-color: var(--primary-500);
			|   border-radius: var(--border-radius-md);
			| }

	h2 3. Overwriting Variables
	p You can overwrite existing variables in your template's `css-variables.scss` or even at the component level for specific overrides.

	h3 Template Level Override
	p If you want to change the primary color for the entire `modern` template:
	pre
		code.language-scss
			| [data-template="modern"] {
			|   --primary-500: #ff00ea; // New vibrant pink
			| }

	h3 Component Level Override
	p You can also override variables for a specific component instance or class:
	pre
		code.language-scss
			| .special-button {
			|   --button-bg-primary: var(--accent-500);
			| }

	h2 4. Standard Design Tokens
	p KatluxToolkit provides a set of standard tokens that you should implement in your `css-variables.scss` for full compatibility:
	ul
		li 
			strong Colors: 
			| `--primary-XXX`, `--neutral-XXX`, `--success-color`, `--error-color`, etc.
		li 
			strong Typography: 
			| `--font-family`, `--font-size-md`, `--font-weight-bold`.
		li 
			strong Layout: 
			| `--layout-header-height`, `--layout-sidebar-width`, `--grid-gap`.
		li 
			strong Components: 
			| `--button-border-radius`, `--input-border-color`.

	.note
		p
			strong Pro Tip: 
			| Check `packages/katlux-toolkit/templates/default/assets/scss/css-variables.scss` for the full list of available tokens that you can override in your custom templates.
</template>

<script lang="ts" setup>
	definePageMeta({
	})
</script>
