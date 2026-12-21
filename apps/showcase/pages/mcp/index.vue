<template lang="pug">
.page-mcp-index
	.hero-banner
		h1 Katlux MCP Ecosystem
		p.lead Modular, single-server Model Context Protocol (MCP) architecture: one Core host loading co-installed or explicitly passed official plugins over a shared RAM index.

	.architecture-banner
		.banner-item
			strong Host Process:
			code @katlux/mcp-core
		.banner-item
			strong Plugins:
			span Core + #[code @katlux/mcp-helper] + #[code @katlux/mcp-workflow]
		.banner-item
			strong Isolation:
			span Core &amp; Workflow contain zero Katlux UI dependencies

	KGrid(direction="column" gap="lg")
		KPanel
			template(#header) 🔌 How the Single-Server Plugin Model Works
			p You only register #[strong one] MCP server in your IDE (#[code @katlux/mcp-core]), co-installed with pinned companion plugins (#[code @katlux/mcp-helper], #[code @katlux/mcp-workflow]) via #[code npx -p] or passed explicitly with #[code --plugin]. For security, Core never scans workspace #[code cwd/node_modules] or #[code packages/]; it mounts only server-installed or explicit allowlisted plugins into one shared process:
			ul.feature-list
				li #[strong Shared In-Memory Graph:] Core builds one RAM-only AST &amp; dependency index (#[code IWorkspaceIndex]) that enrichers extend in real time without redundant disk walks.
				li #[strong Cross-Plugin Batching:] #[code katlux_batch] executes Core inspection, Helper UI queries, and Workflow task operations in one round-trip.
				li #[strong Automatic Workspace Activation:] In non-Katlux repositories (plain Express/Hono/Fastify/TypeScript), Helper auto-disables so zero UI components or DataProvider tools pollute the agent context.

		KGrid(cols="1" gap="md")
			KPanel
				template(#header) 🧠 @katlux/mcp-core (Universal Host &amp; Introspection)
				p.pkg-desc Katlux-agnostic MCP server host, server-scoped plugin loader, cross-plugin #[code katlux_batch], and cross-stack AST/Git/SQL introspection (#[code katlux_inspect_project]).
				.pkg-meta
					span.badge Package: #[code @katlux/mcp-core]
					span.badge Tools: #[code katlux_inspect_project], #[code katlux_batch]
				.action-row
					NuxtLink(to="/mcp/core")
						KButton(type="primary" size="small") Read Core Guide

			KPanel
				template(#header) 🧩 @katlux/mcp-helper (Katlux UI &amp; Providers Plugin)
				p.pkg-desc Katlux-specific toolkit plugin adding #[code katlux_query], #[code katlux_scaffold], #[code katlux_validate_code], and the Katlux AST enricher (#[code providers] &amp; #[code presets] scopes).
				.pkg-meta
					span.badge Package: #[code @katlux/mcp-helper]
					span.badge Depends on: #[code @katlux/mcp-core]
				.action-row
					NuxtLink(to="/mcp/helper")
						KButton(type="primary" size="small") Read Helper Guide

			KPanel
				template(#header) 📋 @katlux/mcp-workflow (Opt-In AI Task Manager)
				p.pkg-desc Optional, Katlux-agnostic plugin enforcing schema-validated CRUD over #[code todo/tasks/], #[code todo/archive/], and #[code todo/INDEX.md] with close-gates and #[code doctor --repair].
				.pkg-meta
					span.badge Package: #[code @katlux/mcp-workflow]
					span.badge Tools: #[code katlux_workflow_init], #[code katlux_workflow_task], #[code katlux_workflow_inspect]
				.action-row
					NuxtLink(to="/mcp/workflow")
						KButton(type="primary" size="small") Read Workflow Guide

			KPanel
				template(#header) ⚙️ IDE &amp; CLI Configuration
				p.pkg-desc Step-by-step setup for Cursor, VS Code Copilot, Antigravity, Claude Desktop, and non-Katlux repos.
				.action-row
					NuxtLink(to="/mcp/setup")
						KButton(type="secondary" size="small") View Setup Guide
</template>

<script lang="ts" setup>
// MCP Ecosystem Overview Page
</script>

<style lang="scss" scoped>
.page-mcp-index {
	padding-bottom: var(--gap-lg, 2rem);

	.hero-banner {
		margin-bottom: 1.5rem;

		h1 {
			font-size: 2.2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading);
		}

		.lead {
			font-size: 1.1rem;
			color: var(--font-color-secondary);
			line-height: 1.6;
		}
	}

	.architecture-banner {
		background-color: var(--info-color-light, #eff6ff);
		border: 1px solid var(--border-color-medium);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		align-items: center;
		margin-bottom: 1.5rem;

		.banner-item {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			font-size: 0.95rem;
		}
	}

	.feature-list {
		margin: 0.75rem 0 0 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}
	}

	.pkg-desc {
		color: var(--font-color-secondary);
		margin-bottom: 0.85rem;
		line-height: 1.55;
	}

	.pkg-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1rem;

		.badge {
			font-size: 0.85rem;
			padding: 0.2rem 0.6rem;
			border-radius: var(--border-radius-sm, 6px);
			background-color: var(--bg-color-secondary);
			border: 1px solid var(--border-color-light);
		}
	}

	.action-row {
		margin-top: 0.5rem;
	}
}
</style>

