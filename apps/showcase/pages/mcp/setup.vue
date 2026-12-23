<template lang="pug">
.page-mcp-setup
	.header-section
		h1 MCP Setup &amp; IDE Configuration
		p.lead Configure your editor once with @katlux/mcp-core; Core loads co-installed and explicitly passed official plugins (@katlux/mcp-helper, @katlux/mcp-workflow) from its own installation and never scans workspace node_modules.

	KGrid(direction="column" gap="lg")
		KPanel
			template(#header) ⚡ Automatic CLI Setup (Katlux Nuxt Projects)
			p Inside any project using #[code @katlux/toolkit], run #[code katlux-ai-init] to sync AI skills, scaffold #[code AGENTS.md] / #[code .agents/rules/rules.md] (including the #[code node_modules] prohibition), and configure IDE MCP (resolving and pinning exact matching versions across #[code @katlux/mcp-core], #[code @katlux/mcp-helper], and #[code @katlux/mcp-workflow] from your lockfile or toolkit), local AI rules (#[code .continuerules], #[code .clinerules], #[code .github/copilot-instructions.md]), &amp; AI exclusions (#[code .cursorignore], VS Code #[code search.exclude] / #[code files.exclude]):
			CodeBlock(lang="bash")
				pre.
					npx @katlux/toolkit@alpha katlux-ai-init --all
					# Or target local VS Code AI assistants (Continue, Cline/Roo, Copilot BYOK/Ollama):
					npx @katlux/toolkit@alpha katlux-ai-init --local

		KPanel
			template(#header) 🔧 Manual IDE Configuration (Exact Version Pinning)
			p Because #[code npx] runs in an isolated temporary cache and Core intentionally blocks scanning untrusted workspace #[code node_modules], manual configs should co-install and pin exact matching versions via #[code -p] and wire companion plugins with #[code --plugin] (replace #[code &lt;version&gt;] with your exact pinned release from #[code package.json] / lockfiles, or let #[code katlux-ai-init] populate it automatically — never use unpinned #[code @alpha] or legacy #[code @katlux/mcp]):
			KTabs
				KTabItem(title="Cursor / Antigravity" :isOpen="true")
					CodeBlock(lang="json")
						pre.
							{
							  "mcpServers": {
							    "katlux": {
							      "command": "npx",
							      "args": [
							        "-y",
							        "-p", "@katlux/mcp-core@&lt;version&gt;",
							        "-p", "@katlux/mcp-helper@&lt;version&gt;",
							        "-p", "@katlux/mcp-workflow@&lt;version&gt;",
							        "katlux-mcp-core",
							        "--plugin", "@katlux/mcp-helper",
							        "--plugin", "@katlux/mcp-workflow"
							      ]
							    }
							  }
							}
				KTabItem(title="VS Code Copilot")
					CodeBlock(lang="json")
						pre.
							{
							  "servers": {
							    "katlux": {
							      "type": "stdio",
							      "command": "npx",
							      "args": [
							        "-y",
							        "-p", "@katlux/mcp-core@&lt;version&gt;",
							        "-p", "@katlux/mcp-helper@&lt;version&gt;",
							        "-p", "@katlux/mcp-workflow@&lt;version&gt;",
							        "katlux-mcp-core",
							        "--plugin", "@katlux/mcp-helper",
							        "--plugin", "@katlux/mcp-workflow"
							      ]
							    }
							  }
							}
				KTabItem(title="Continue / Cline / Local AI")
					p Generate the compact Katlux Local AI Cheat Card (#[code .continuerules], #[code .clinerules], #[code .github/copilot-instructions.md]) and Continue MCP YAML (#[code .continue/mcpServers/katlux.yaml]) with #[code --local] (or individually via #[code --continue] / #[code --cline], also included in #[code --vscode] / #[code --all]):
					CodeBlock(lang="yaml")
						pre.
							name: Katlux MCP
							version: 0.0.1
							schema: v1
							mcpServers:
							  - name: katlux
							    command: npx
							    args:
							      - -y
							      - -p
							      - "@katlux/mcp-core@&lt;version&gt;"
							      - -p
							      - "@katlux/mcp-helper@&lt;version&gt;"
							      - -p
							      - "@katlux/mcp-workflow@&lt;version&gt;"
							      - katlux-mcp-core
							      - --plugin
							      - "@katlux/mcp-helper"
							      - --plugin
							      - "@katlux/mcp-workflow"
				KTabItem(title="Context Size & Budget")
					p Tune #[code KATLUX_MCP_BUDGET] to match your model's context window (#[code compact] ~850 tokens for tighter context windows, #[code balanced] default ~900–2400 tokens, #[code max] ~1200–2750 tokens). For local 7B–32B coding models on Ollama or llama.cpp, set #[code KATLUX_MCP_MODE=local] to flatten tool JSON schemas (zero #[code oneOf]/#[code anyOf] or nested batch arrays), emit ultra-short instructions, and activate #[code compact] output automatically. If your IDE spawns MCP servers from #[code $HOME] or #[code /], also set #[code cwd] to your project root:
					CodeBlock(lang="json")
						pre.
							{
							  "mcpServers": {
							    "katlux": {
							      "command": "npx",
							      "cwd": "/path/to/your-project",
							      "args": [
							        "-y",
							        "-p", "@katlux/mcp-core@&lt;version&gt;",
							        "-p", "@katlux/mcp-helper@&lt;version&gt;",
							        "-p", "@katlux/mcp-workflow@&lt;version&gt;",
							        "katlux-mcp-core",
							        "--plugin", "@katlux/mcp-helper",
							        "--plugin", "@katlux/mcp-workflow"
							      ],
							      "env": { "KATLUX_MCP_MODE": "local" }
							    }
							  }
							}
				KTabItem(title="Non-Katlux Repo (Core + Workflow)")
					p Use Core + Workflow in any non-Katlux backend or library without installing Katlux UI components (pin matching versions in your IDE config or install into devDependencies):
					CodeBlock(lang="bash")
						pre.
							npm install -D @katlux/mcp-core@&lt;version&gt; @katlux/mcp-workflow@&lt;version&gt;
							# Or spawn directly with pinned co-installation:
							npx -y -p @katlux/mcp-core@&lt;version&gt; -p @katlux/mcp-workflow@&lt;version&gt; katlux-mcp-core --plugin @katlux/mcp-workflow
							# Optional human task viewer CLI (or add "tasks": "katlux-tasks" to package.json):
							npx katlux-tasks --milestones

		KPanel
			template(#header) 📊 Token Analysis &amp; With-vs-Without Katlux Benchmarking
			p Measure session efficiency across Antigravity, Claude Code, Cursor, and Codex transcripts with separated reasoning tokens, cumulative multi-turn API-billed input context accounting, and side-by-side A/B benchmark comparisons (see #[code docs/benchmarks/with-vs-without-katlux.md] for the standardized 5-task prompt suite):
			CodeBlock(lang="bash")
				pre.
					# Inspect single session (cumulative input, output, reasoning tokens, turns, touched LOC)
					npx @katlux/toolkit@alpha katlux-tokens 1

					# Compare Baseline (Without Katlux) vs With Katlux (+ MCP) side-by-side
					npx @katlux/toolkit@alpha katlux-tokens --compare &lt;baseline&gt; &lt;katlux&gt;
					npx @katlux/toolkit@alpha katlux-tokens --compare ./baseline.jsonl ./katlux.jsonl --md --save
</template>

<script lang="ts" setup>
// MCP IDE Setup page
</script>

<style lang="scss" scoped>
.page-mcp-setup {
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
}
</style>

