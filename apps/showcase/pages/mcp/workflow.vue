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
				li #[code katlux_workflow_task] — Schema-only mutations: #[code create] (allocates next ID across active &amp; archived files), #[code update] (fields &amp; acceptance criteria checkboxes), #[code transition] (enforces #[code [ ] TODO], #[code [~] IN PROGRESS], #[code PAUSED (Feature Freeze)], #[code [x] CLOSED] + close gate blocking close while any criterion is unchecked, requiring verification #[code notes] when #[code --allow-exec] is off, plus opt-in #[code runCheck]/#[code runTest] completion gates gated behind #[code --allow-exec] / #[code KATLUX_MCP_ALLOW_EXEC=1] that auto-detect standard root #[code package.json] scripts — #[code ai:check], #[code check], or #[code typecheck]/#[code lint] for checks and #[code ai:test], #[code test:unit], or #[code test] for tests — failing loudly if missing and running via SafeExec with timeout, batch rate cap, and untrusted-content error marking), and #[code archive] (moves to #[code todo/archive/&lt;milestone&gt;/]). Both #[code create] and #[code update] enforce the one-task-one-concern gate (criteria/file caps plus cross-subsystem spread and disjoint multi-concern bundling detection).
				li #[code katlux_workflow_inspect] — Structured queries: #[code list], #[code get], #[code milestones] (active &amp; archived counts per milestone), #[code archive] (indexes all historical archive files and tags malformed ones #[code [legacy format]]), and #[code doctor] (detects malformed headers, invalid statuses, missing sections, index desyncs, duplicate IDs, and stale file refs; supports #[code repair: true] on active files while leaving archives immutable).

		KPanel
			template(#header) 🖥️ Human Task CLI (katlux-tasks)
			p #[code @katlux/mcp-workflow] ships the #[code katlux-tasks] binary for browsing, filtering, sorting, and inspecting #[code todo/] tasks and milestones directly from your terminal using the exact same parser and milestone summary logic as the MCP tools.
			p Add a #[code tasks] script to your project's #[code package.json] (or run #[code npx @katlux/toolkit@alpha katlux-ai-init --scripts] after installing #[code @katlux/mcp-workflow] to inject it automatically):
			CodeBlock(lang="json")
				pre.
					{
					  "scripts": {
					    "tasks": "katlux-tasks"
					  }
					}
			CodeBlock(lang="bash")
				pre.
					# Default: open ([ ] TODO) + ongoing ([~] IN PROGRESS), ordered by priority -> milestone -> ID
					npm run tasks

					# Filter by status, priority, milestone, or component
					npm run tasks -- --status todo,paused
					npm run tasks -- --status all --sort milestone
					npm run tasks -- --priority P1 --milestone v1.0.0

					# List milestones with active &amp; archived counts
					npm run tasks -- --milestones
					npm run tasks -- --milestones --active-only

					# View full details for an active or archived task
					npm run tasks -- --id &lt;ID&gt;
					npx katlux-tasks --json

		KPanel
			template(#header) 🤖 AI Agent Integration Guide
			p Keep humans on #[code katlux-tasks] (#[code npm run tasks]) and AI coding agents on the schema-enforced MCP tools. Paste this snippet into your repository's #[code AGENTS.md] (or local IDE rules):
			CodeBlock(lang="markdown")
				pre.
					## Task &amp; Workflow Management
					- Never read, write, or edit `todo/**` directly.
					- Use `katlux_workflow_inspect(action="list", status/priority/milestone/component, sortBy="priority"|"id"|"milestone")` for compact ID + Title lists.
					- Use `katlux_workflow_inspect(action="milestones")` for milestone counts and status rollups.
					- Use `katlux_workflow_inspect(action="get", id="&lt;ID&gt;")` for full single-task details.
					- Use `katlux_workflow_task` for `create`, `update`, `transition`, and `archive`.
					- When suggesting a terminal command for humans, recommend `npm run tasks`.

		KPanel
			template(#header) 📋 Example Batch Call via katlux_batch
			CodeBlock(lang="json")
				pre.
					{
					  "calls": [
					    { "tool": "katlux_workflow_inspect", "args": { "action": "milestones" } },
					    { "tool": "katlux_workflow_inspect", "args": { "action": "list", "status": "todo,in-progress", "sortBy": "priority" } }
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

