<template lang="pug">
.page-mcp-workflow
	.header-section
		h1 @katlux/mcp-workflow
		p.lead Optional, Katlux-agnostic AI task &amp; workflow plugin enforcing schema-validated CRUD, close gates, and automated todo/INDEX.md repairs.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/mcp-workflow
		.banner-item
			strong Opt-In:
			span Works inside any Git/TypeScript/Node/Nuxt repository
		.banner-item
			strong Dependency:
			code @katlux/mcp-core

	KGrid(direction="column" gap="lg")
		KPanel
			template(#header) 📦 Opt-In Installation
			p #[code @katlux/mcp-workflow] is #[strong optional] and independent from Katlux UI packages. Install it only in teams adopting schema-enforced AI #[code todo/] workflows:
			CodeBlock(lang="bash")
				pre.
					npm install -D @katlux/mcp-workflow@alpha

		KPanel
			template(#header) 🔧 Workflow Tools
			ul.tool-list
				li #[code katlux_workflow_init] — Bootstraps #[code todo/tasks/], #[code todo/archive/], and #[code todo/INDEX.md] idempotently without overwriting existing tasks.
				li #[code katlux_workflow_task] — Schema-only mutations: #[code create] (allocates next ID across active &amp; archived files), #[code update] (fields &amp; acceptance criteria checkboxes), #[code transition] (enforces #[code [ ] TODO], #[code [~] IN PROGRESS], #[code PAUSED (Feature Freeze)], #[code [x] CLOSED] + close gate blocking close while any criterion is unchecked, plus opt-in #[code runCheck]/#[code runTest] completion gates gated behind #[code --allow-exec] / #[code KATLUX_MCP_ALLOW_EXEC=1] and pinned strictly to the workspace root via SafeExec with timeout, batch rate cap, and untrusted-content error marking), and #[code archive] (moves to #[code todo/archive/&lt;milestone&gt;/]). Both #[code create] and #[code update] enforce the one-task-one-concern gate (criteria/file caps plus cross-subsystem spread and disjoint multi-concern bundling detection).
				li #[code katlux_workflow_inspect] — Structured queries: #[code list], #[code get], #[code archive] (indexes all historical archive files and tags malformed ones #[code [legacy format]]), and #[code doctor] (detects malformed headers, invalid statuses, missing sections, index desyncs, duplicate IDs, and stale file refs; supports #[code repair: true] on active files while leaving archives immutable).

		KPanel
			template(#header) 📋 Example Batch Call via katlux_batch
			CodeBlock(lang="json")
				pre.
					{
					  "calls": [
					    { "tool": "katlux_workflow_inspect", "args": { "action": "doctor" } },
					    { "tool": "katlux_workflow_inspect", "args": { "action": "list", "status": "open" } }
					  ]
					}
</template>

<script lang="ts" setup>
// @katlux/mcp-workflow documentation page
</script>

<style lang="scss" scoped>
.page-mcp-workflow {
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
			margin-bottom: 0.5rem;
		}
	}
}
</style>

