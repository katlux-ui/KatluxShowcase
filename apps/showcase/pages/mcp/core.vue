<template lang="pug">
.page-mcp-core
	.header-section
		h1 @katlux/mcp-core
		p.lead Katlux-agnostic MCP server host, server-scoped plugin loader, cross-plugin batch dispatcher, and deep workspace introspection engine.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/mcp-core
		.banner-item
			strong Path:
			code packages/katlux-mcp-core
		.banner-item
			strong Dependencies:
			span Zero Katlux UI coupling

	KGrid(direction="column" gap="lg")
		KPanel
			template(#header) 🔍 Workspace Introspection (#[code katlux_inspect_project])
			p Indexes Vue, TypeScript, JavaScript (#[code .ts]/#[code .js]/#[code .mjs]/#[code .cjs]), Markdown docs (#[code .md]/#[code .mdx]), config files (#[code package.json], #[code tsconfig.json], #[code *.config.*], JSON/YAML/TOML), CSS/SCSS stylesheets (class selectors, #[code --token:] definitions, #[code var(--token)] consumptions, and SCSS #[code $variables]/#[code @mixins]), SQL DDL, Drizzle/Prisma/Kysely/Mongoose models, Nuxt H3 and Hono/Express/Fastify server routes (with request/response contracts and client HTTP caller edges), Git semantic diffs, and task references purely in RAM (never writes cache files to disk or accesses #[code node_modules] or secret-denylisted paths), using lazy filesystem watcher dirty-flag invalidation (with automatic mtime delta fallback) and incremental per-file graph patching.
			ul.scope-list
				li #[code overview] — Project framework, dependencies, npm scripts, dependency/cycle health diagnostics, active MCP plugins, and index RAM telemetry
				li #[code stats] — Index latency, file kind distribution, dependency/cycle warning counts, and token-efficiency diagnostics
				li #[code components] — Generic Vue SFC definitions (declared props, emits, slots, template bindings, and top-level #[code &lt;template&gt;], #[code &lt;script&gt;], and #[code &lt;style&gt;] #[code [Lstart-Lend]] section ranges)
				li #[code types] — Exported interfaces, types, classes, enums, and function signatures
				li #[code sql] — Chronological SQL &amp; JS/TS migration timeline ordering (Drizzle, Knex, Supabase, TypeORM), effective post-migration schemas, indexes/enums/triggers/RLS policies, ORM-vs-migration drift warnings, and embedded NoSQL/SQL query mapping
				li #[code slice] — Bidirectional dependency graph trace for any symbol, npm package, #[code package.json]/#[code scripts], #[code circular] import chain, CSS class/token, SCSS variable/mixin, route, or DB table across workspace aliases, auto-imported composables/stores/utils, client HTTP calls (#[code $fetch], #[code useFetch], #[code useAsyncData], #[code fetch], #[code axios]), route contracts, missing/unused dependency diagnostics, style definition-to-consumer edges (with undefined token and unused scoped class diagnostics), SFC section ranges, and #[code [Lstart-Lend]] #[code usedBy] edges
				li #[code diff] — Semantic symbol &amp; UI prop diff across working tree or commit ranges
				li #[code tests] — Unit, E2E, and BDD #[code .feature] / step-definition mapping with untested-symbol warnings
				li #[code files] — RAM-indexed workspace file discovery and bounded literal/text lookup across #[code .md] docs, #[code bin/*.mjs] CLI scripts, config files, and source code (with glob/prefix filters #[code path:], #[code text:], #[code kind:], secret redaction, and #[code KATLUX_MCP_BUDGET] caps)
			p Output budgets scale automatically by query intent (#[code ~900] tokens for summary scopes, #[code ~1500] tokens for structural graphs, #[code ~2400] tokens with #[code includeCode: true]) and can be tuned by context size via #[code KATLUX_MCP_BUDGET=compact|balanced|max]. For 7B–32B local models (Ollama, llama.cpp), set #[code KATLUX_MCP_MODE=local] to activate flat primitive tool schemas (zero #[code oneOf]/#[code anyOf] unions, omitted #[code katlux_batch]), ultra-short server instructions, and the #[code compact] output budget automatically. Workspace indexing is deferred until the first inspection tool call by default; pass #[code --prewarm] or set #[code KATLUX_MCP_PREWARM=1] to opt into background pre-warming at server startup.

		KPanel
			template(#header) ⚡ Cross-Plugin Batching (#[code katlux_batch])
			p Executes heterogeneous calls across Core and every active plugin (#[code @katlux/mcp-helper], #[code @katlux/mcp-workflow]) sequentially in a single tool round-trip with per-batch workspace snapshot coalescing (capped at 20 calls per batch, with per-batch rate limits on completion script execution).

		KPanel
			template(#header) 🧩 Plugin Extension API (#[code IMcpPlugin])
			p Official plugins export #[code createPlugin] implementing #[code IMcpPlugin] (#[code getTools], #[code handleTool], #[code enricher], and #[code isActiveForWorkspace]). Core discovers allowlisted #[code @katlux/mcp-*] packages co-installed inside its own server installation or passed explicitly via #[code --plugin] (never scanning untrusted workspace #[code cwd/node_modules]).
			CodeBlock(lang="bash")
				pre.
					# Standalone inspection stats:
					npx @katlux/mcp-core@alpha --stats
</template>

<script lang="ts" setup>
// @katlux/mcp-core documentation page
</script>

<style lang="scss" scoped>
.page-mcp-core {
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

	.scope-list {
		margin: 0.75rem 0 0 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.4rem;
		}
	}
}
</style>

