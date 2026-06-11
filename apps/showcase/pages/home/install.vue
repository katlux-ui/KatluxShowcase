<template lang="pug">
.installation-page
	h1 Installation
	p.api-description Learn how to set up the Katlux Toolkit in your Nuxt 3 application. Choose between a basic quickstart or a complete, production-ready setup.

	KTabs
		KTabItem(title="Quick Start" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Initialize Nuxt
					p Create a new Nuxt 3 project using the official CLI:
					CodeBlock(lang="bash")
						pre.
							npx nuxi@latest init my-katlux-app
							cd my-katlux-app

				KPanel
					template(#header) 2. Install Core Toolkit
					p Install the core Katlux package:
					CodeBlock(lang="bash")
						pre.
							npm install @katlux/toolkit

				KPanel
					template(#header) 3. Configure Nuxt Module
					p Register the module in your #[code nuxt.config.ts] file:
					CodeBlock(lang="typescript")
						pre.
							export default defineNuxtConfig({
								modules: [
									'@katlux/toolkit'
								]
							})

				KPanel
					template(#header) 4. Test Usage
					p Use Katlux components globally in your Vue files:
					CodeBlock(lang="vue")
						pre.
							&lt;template lang="pug"&gt;
							KButton(type="primary") Hello Katlux!
							&lt;/template&gt;

		KTabItem(title="Production Setup")
			KGrid(direction="column" gap="lg")
				.info-banner
					p #[strong Complete Stack:] Production-grade applications leverage the full power of Katlux by combining the core toolkit, data providers for state/caching, and visual presets.

				KPanel
					template(#header) 1. Install Full Ecosystem
					p Install the toolkit, providers, presets, and any block collections you need:
					CodeBlock(lang="bash")
						pre.
							npm install @katlux/toolkit @katlux/providers @katlux/preset-modern @katlux/block-ecommerce @katlux/block-charts

				KPanel
					template(#header) 2. Configure nuxt.config.ts
					p For a fully isomorphic and performant production build, configure transpilation, auto-imports mappings, and optimizer exclusions:
					CodeBlock(lang="typescript")
						pre.
							export default defineNuxtConfig({
								modules: [
									'@katlux/toolkit',
									'@katlux/preset-modern',
									// Inline module hook to map preset SCSS paths to precompiled CSS
									(_, nuxt) => {
										nuxt.hook('app:resolve', () => {
											nuxt.options.css = nuxt.options.css.map(path =>
												path.includes('@katlux/preset-modern') ? path.replace('.scss', '.css') : path
											)
										})
									}
								],
								
								// 1. Ensure packages compile correctly during SSR
								build: {
									transpile: [
										'@katlux/providers',
										'@katlux/toolkit',
										'@katlux/preset-modern'
									]
								},

								// 2. Enable auto-imports for Katlux providers
								imports: {
									global: true,
									transform: {
										include: [
											/[\\/]node_modules[\\/]@katlux[\\/]providers/
										]
									}
								},

								vite: {
									// 3. Exclude providers from Vite optimizeDeps to ensure hot-reloads
									optimizeDeps: {
										exclude: ['@katlux/providers']
									},
									
									// 4. Resolve preset style assets to compiled CSS
									resolve: {
										alias: {
											'@katlux/preset-modern/dist/runtime/assets/scss/index.scss': '@katlux/preset-modern/dist/runtime/assets/scss/index.css'
										}
									}
								},

								// 5. Configure active preset
								katluxToolkit: {
									activePreset: 'modern'
								}
							})

				KPanel
					template(#header) 3. Configure app.config.ts
					p Register the preset options and specify the active design template in your #[code app.config.ts]:
					CodeBlock(lang="typescript")
						pre.
							export default defineAppConfig({
								katluxToolkit: {
									presetList: [
										{ name: 'Default', value: 'default' },
										{ name: 'Modern', value: 'modern' }
									],
									activePreset: 'modern'
								}
							})

	KPanel(style="margin-top: 2rem;")
		template(#header) 🤖 AI Assistant Integration (Optional)
		p If you use AI coding assistants (like Cursor, GitHub Copilot, ChatGPT, or Gemini) to build your application, you can include the #[code KATLUX_AI_REFERENCE.md] file in your project root directory.
		p This document contains the authoritative reference rules, component APIs, data provider configurations, and development standards (like using Pug and custom templates). Providing this context to your AI assistant will ensure it writes correct, high-fidelity Katlux implementations out of the box.
		CodeBlock(lang="bash")
			pre.
				# Download the AI Reference file to your repository root:
				curl -sS "https://raw.githubusercontent.com/katlux-ui/KatluxShowcase/refs/heads/master/KATLUX_AI_REFERENCE.md" -o KATLUX_AI_REFERENCE.md
</template>

<script lang="ts" setup>
// Installation page comparing Quick Start and Production setup
</script>

<style lang="scss" scoped>
.installation-page {
	padding-bottom: var(--gap-lg, 2rem);

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}

	code {
		background-color: var(--background-color-medium, #f3f4f6);
		padding: 0.2rem 0.4rem;
		border-radius: var(--border-radius-sm, 4px);
		font-family: var(--font-family-mono, monospace);
		font-size: 0.9em;
	}

	.info-banner {
		background-color: var(--info-color-light, #eff6ff);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1.25rem 1.5rem;
		border-radius: var(--border-radius-md, 8px);
		color: var(--font-color-primary, #1e293b);
		font-size: 0.95rem;
		line-height: 1.6;
		margin-bottom: 0.5rem;

		strong {
			color: var(--info-color, #2563eb);
		}
	}
}
</style>