<template lang="pug">
.page-mcp-helper
	.header-section
		h1 @katlux/mcp-helper
		p.lead Katlux UI &amp; DataProvider knowledge plugin for @katlux/mcp-core — auto-activating whenever a workspace depends on @katlux/* packages.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/mcp-helper
		.banner-item
			strong Path:
			code packages/katlux-mcp-helper
		.banner-item
			strong Dependency:
			code @katlux/mcp-core

	KGrid(direction="column" gap="lg")
		KPanel
			template(#header) 📦 Installation
			p Installing #[code @katlux/mcp-helper] automatically installs #[code @katlux/mcp-core] as a dependency:
			CodeBlock(lang="bash")
				pre.
					npm install -D @katlux/mcp-helper@alpha

		KPanel
			template(#header) 🛠️ Contributed Tools &amp; AST Enrichers
			ul.tool-list
				li #[code katlux_query] — Decision-complete lookup with inline constraint headers, linked type signatures, and fuzzy/synonym resolution across #[code component:*], #[code prop:*], #[code provider:*] (including #[code provider:all]), #[code composable:*], #[code helper:*], #[code preset:*], #[code init:*], #[code config:*], #[code migration:code], #[code migration:encryption] (#[code crypto:migration]), #[code type:*], #[code token:*], #[code icon:*], and #[code crypto:*]
				li #[code katlux_scaffold] — Scaffolds Pug components, #[code C*DataProvider] recipes, CRUD pages, presets, and preset component overrides
				li #[code katlux_validate_code] — Pre-flight validation with exact drop-in replacement fix hints for top-level Katlux imports, #[code :rows]/#[code :items] on DataProvider components, raw #[code &lt;template&gt;] tags, hardcoded hex colors, unknown props, inline styles, invalid CSS tokens, and deprecated/renamed symbols from the code-migrations manifest
				li #[strong AST &amp; Graph Enricher:] Adds #[code providers] and #[code presets] scopes to #[code katlux_inspect_project], extracts #[code C*DataProvider] bindings, validates preset contract drift, and links #[code IDataFilter] server routes

		KPanel
			template(#header) 🛡️ Workspace Auto-Gating
			p #[code @katlux/mcp-helper] checks #[code package.json] for #[code @katlux/*] dependencies. In non-Katlux repositories, its tools and enrichers stay disabled automatically so AI agents receive zero noise.
</template>

<script lang="ts" setup>
// @katlux/mcp-helper documentation page
</script>

<style lang="scss" scoped>
.page-mcp-helper {
	padding-bottom: var(--gap-lg, 2rem);

	.header-section {
		margin-bottom: 1.5rem;

		h1 {
			font-size: 2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading);
		}

		.lead {
			color: var(--font-color-secondary);
			font-size: 1.05rem;
		}
	}

	.package-banner {
		display: flex;
		flex-wrap: wrap;
		gap: 1.25rem;
		padding: 0.9rem 1.1rem;
		border-radius: var(--border-radius-md, 8px);
		border: 1px solid var(--border-color-light);
		background-color: var(--bg-color-secondary);
		margin-bottom: 1.5rem;

		.banner-item {
			display: flex;
			gap: 0.45rem;
			align-items: center;
		}
	}

	.tool-list {
		margin: 0.5rem 0 0 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.45rem;
		}
	}
}
</style>

