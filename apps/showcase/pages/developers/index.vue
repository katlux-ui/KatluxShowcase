<template lang="pug">
.page-developers-index
	.hero-banner
		h1 Katlux Developer Hub
		p.lead Central developer documentation for Katlux UI packages, showcase application, and development resources.

	.github-banner
		.banner-item
			strong GitHub Repository:
			a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") https://github.com/katlux-ui/KatluxShowcase
			span.opensource-note  (We will open source it soon)
		.banner-item
			strong Monorepo:
			code KatluxShowcase

	KGrid(direction="column" gap="lg")
		.section-title Developer Documentation & Packages

		KGrid(cols="1" gap="md")
			KPanel
				template(#header) 💻 Katlux Showcase
				p.repo-desc Primary repository, monorepo setup guide, and showcase application for developing and testing Katlux UI components.
				.repo-meta
					span.badge Path: #[code apps/showcase]
				.action-row
					NuxtLink(to="/developers/showcase")
						KButton(type="primary" size="small") View Showcase & Monorepo Setup Guide

			KPanel
				template(#header) 🛠️ @katlux/toolkit
				p.repo-desc Core UI component library and Nuxt 3 module providing responsive components, directives, and utility hooks.
				.repo-meta
					span.badge Path: #[code packages/katlux-toolkit]
				.action-row
					NuxtLink(to="/developers/toolkit")
						KButton(type="primary" size="small") View Toolkit Guide

			KPanel
				template(#header) ⚡ @katlux/providers
				p.repo-desc Isomorphic Data, Cache, and Request Providers for state management, client/server side caching, and API integration.
				.repo-meta
					span.badge Path: #[code packages/katlux-providers]
				.action-row
					NuxtLink(to="/developers/providers")
						KButton(type="primary" size="small") View Providers Guide

			KPanel
				template(#header) 🎨 @katlux/presets
				p.repo-desc Theme architecture, design tokens, and CSS/SCSS styling presets for Katlux UI applications.
				.repo-meta
					span.badge Path: #[code packages/katlux-preset-modern]
				.action-row
					NuxtLink(to="/developers/presets")
						KButton(type="primary" size="small") View Presets Guide

			KPanel
				template(#header) 🌐 i18n & Localization
				p.repo-desc Zero-dependency built-in fallback translations, multi-language dictionary overrides, and @nuxtjs/i18n integration.
				.repo-meta
					span.badge Feature: #[code useKatluxI18n]
				.action-row
					NuxtLink(to="/developers/i18n")
						KButton(type="primary" size="small") View i18n Guide

			KPanel
				template(#header) 🧠 @katlux/mcp-core
				p.repo-desc Katlux-agnostic MCP server host, workspace plugin auto-discovery loader, cross-plugin batch dispatcher, and deep architectural workspace introspection.
				.repo-meta
					span.badge Path: #[code packages/katlux-mcp-core]
				.action-row
					NuxtLink(to="/mcp/core")
						KButton(type="primary" size="small") View MCP Core Docs

			KPanel
				template(#header) 🧩 @katlux/mcp-helper
				p.repo-desc Katlux UI component/provider/token query engine, scaffolding, validator, and Katlux AST workspace enricher plugin.
				.repo-meta
					span.badge Path: #[code packages/katlux-mcp-helper]
				.action-row
					NuxtLink(to="/mcp/helper")
						KButton(type="primary" size="small") View MCP Helper Docs

			KPanel
				template(#header) 📋 @katlux/mcp-workflow
				p.repo-desc Optional Katlux-agnostic schema-enforced AI task, archive, and todo/INDEX.md doctor plugin.
				.repo-meta
					span.badge Path: #[code packages/katlux-mcp-workflow]
				.action-row
					NuxtLink(to="/mcp/workflow")
						KButton(type="primary" size="small") View MCP Workflow Docs
</template>

<script lang="ts" setup>
// Developer Hub Overview Page
</script>

<style lang="scss" scoped>
.page-developers-index {
	padding-bottom: var(--gap-lg, 2rem);

	.hero-banner {
		margin-bottom: 1.5rem;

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

	.github-banner {
		background-color: var(--info-color-light, #eff6ff);
		border: 1px solid var(--border-color-medium, #dbeafe);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		align-items: center;
		margin-bottom: 1.5rem;

		.banner-item {
			font-size: 0.95rem;

			strong {
				margin-right: 0.5rem;
				color: var(--font-color-heading, #1e293b);
			}

			a {
				color: var(--link-color, var(--primary-500, #2563eb));
				text-decoration: none;
				font-weight: 500;

				&:hover {
					text-decoration: underline;
					color: var(--link-hover-color, var(--primary-700, #1d4ed8));
				}
			}

			:not(pre) > code {
				background-color: var(--neutral-200);
				color: var(--font-color-primary);
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
			}

			.opensource-note {
				font-size: 0.85rem;
				color: var(--font-color-secondary, #64748b);
				font-style: italic;
				margin-left: 0.5rem;
			}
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

			:not(pre) > code {
				font-family: var(--font-family-mono, monospace);
				color: var(--primary-500);
			}
		}
	}

	.action-row {
		margin-top: 0.5rem;
	}
}
</style>
