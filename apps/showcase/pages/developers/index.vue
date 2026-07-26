<template lang="pug">
.page-developers-index
	.hero-banner
		h1 Katlux Developer Hub
		p.lead Central developer documentation for the Katlux UI monorepo architecture, core packages, and development workflows.

	KGrid(direction="column" gap="lg")
		.section-title Monorepo Packages & Applications

		KGrid(cols="1" gap="md")
			KPanel
				template(#header) 💻 Katlux Showcase
				p.repo-desc Showcase documentation portal & application for developing and testing Katlux UI components.
				.repo-meta
					span.badge Repository: #[a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") github.com/katlux-ui/KatluxShowcase]
					span.badge Path: #[code apps/showcase]
				.action-row
					NuxtLink(to="/developers/showcase")
						KButton(type="primary" size="small") View Development Guide

			KPanel
				template(#header) 🛠️ @katlux/toolkit
				p.repo-desc Core UI component library and Nuxt 3 module providing responsive components, directives, and utility hooks.
				.repo-meta
					span.badge Repository: #[a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") github.com/katlux-ui/KatluxShowcase]
					span.badge Path: #[code packages/katlux-toolkit]
				.action-row
					NuxtLink(to="/developers/toolkit")
						KButton(type="primary" size="small") View Development Guide

			KPanel
				template(#header) ⚡ @katlux/providers
				p.repo-desc Isomorphic Data, Cache, and Request Providers for state management, client/server side caching, and API integration.
				.repo-meta
					span.badge Repository: #[a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") github.com/katlux-ui/KatluxShowcase]
					span.badge Path: #[code packages/katlux-providers]
				.action-row
					NuxtLink(to="/developers/providers")
						KButton(type="primary" size="small") View Development Guide

			KPanel
				template(#header) 🎨 @katlux/presets
				p.repo-desc Theme architecture, design tokens, and CSS/SCSS styling presets for Katlux UI applications.
				.repo-meta
					span.badge Repository: #[a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") github.com/katlux-ui/KatluxShowcase]
					span.badge Path: #[code packages/katlux-preset-modern]
				.action-row
					NuxtLink(to="/developers/presets")
						KButton(type="primary" size="small") View Development Guide

		KPanel(style="margin-top: 1rem;")
			template(#header) 🚀 Quick Monorepo Workflow
			p Clone the Katlux monorepo to develop packages and the showcase application locally:
			CodeBlock(lang="bash")
				pre.
					# 1. Clone the KatluxShowcase monorepo repository
					git clone https://github.com/katlux-ui/KatluxShowcase.git
					cd KatluxShowcase

					# 2. Install monorepo dependencies
					npm install

					# 3. Start local development server
					npm run dev
</template>

<script lang="ts" setup>
// Developer Hub Overview Page
</script>

<style lang="scss" scoped>
.page-developers-index {
	padding-bottom: var(--gap-lg, 2rem);

	.hero-banner {
		margin-bottom: 2rem;

		h1 {
			font-size: 2.2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading, #111827);
		}

		.lead {
			font-size: 1.1rem;
			color: var(--font-color-secondary, #4b5563);
			line-height: 1.6;
		}
	}

	.section-title {
		font-size: 1.3rem;
		font-weight: 600;
		margin-bottom: 0.5rem;
		color: var(--font-color-heading, #111827);
	}

	.repo-desc {
		font-size: 0.95rem;
		line-height: 1.5;
		color: var(--font-color-primary, #374151);
		margin-bottom: 0.8rem;
	}

	.repo-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 1rem;

		.badge {
			display: inline-flex;
			align-items: center;
			background-color: var(--background-color-medium, #f3f4f6);
			border: 1px solid var(--border-color-light, #e5e7eb);
			padding: 0.3rem 0.6rem;
			border-radius: 6px;
			font-size: 0.85rem;

			a {
				color: var(--color-primary-600, #2563eb);
				text-decoration: none;
				font-weight: 500;
				margin-left: 0.25rem;

				&:hover {
					text-decoration: underline;
				}
			}

			code {
				font-family: var(--font-family-mono, monospace);
				color: var(--color-primary-700, #1d4ed8);
				margin-left: 0.25rem;
			}
		}
	}

	.action-row {
		margin-top: 0.5rem;
	}
}
</style>
