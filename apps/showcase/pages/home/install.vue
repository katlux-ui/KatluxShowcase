<template lang="pug">
.installation-page
	h1 Installation
	p.api-description This guide will help you create a new Katlux application from scratch using Nuxt.

	KGrid(direction="column")
		KPanel
			template(#header) 1. Initialize Nuxt
			p Start by creating a new Nuxt project using the official starter:
			CodeBlock(lang="bash")
				pre.
					npx nuxi@latest init my-katlux-app
					cd my-katlux-app

		KPanel
			template(#header) 2. Install Katlux
			p Install the core Katlux toolkit:
			CodeBlock(lang="bash")
				pre.
					npm install @katlux/toolkit

		KPanel
			template(#header) 3. Configure Nuxt
			p Register the Katlux module in your #[code nuxt.config.ts]:
			CodeBlock(lang="typescript")
				pre.
					export default defineNuxtConfig({
						modules: [
							'@katlux/toolkit'
						]
					})

		KPanel
			template(#header) 4. Basic Usage
			p You can now use Katlux components in your Vue files. For example, add a #[code KButton] to #[code app.vue]:
			CodeBlock(lang="vue")
				pre.
					&lt;template lang="pug"&gt;
					KButton(type="primary") Hello Katlux!
					&lt;/template&gt;
</template>

<script lang="ts" setup></script>

<style lang="scss" scoped>
.installation-page {
	padding-bottom: var(--gap-lg);

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}

	code {
		background-color: var(--color-bg-secondary);
		padding: 0.2rem 0.4rem;
		border-radius: 4px;
		font-family: monospace;
	}
}
</style>