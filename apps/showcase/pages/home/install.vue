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
							npm install @katlux/toolkit@alpha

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
					p Install the toolkit, providers, presets, any block collections you need, plus the Katlux UI MCP Helper plugin (which brings #[code @katlux/mcp-core] automatically as its dependency):
					CodeBlock(lang="bash")
						pre.
							npm install @katlux/toolkit@alpha @katlux/providers@alpha @katlux/preset-modern@alpha @katlux/block-ecommerce@alpha @katlux/block-charts@alpha
							npm install -D @katlux/mcp-helper@alpha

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

	KPanel.section-panel
		template(#header) 📦 Available Packages
		p All official Katlux packages are published under the #[code @alpha] npm dist-tag. Install only the packages your project needs.
		.table-scroll
			table.api-table
				thead
					tr
						th Package
						th Category
						th Description
						th Install Command
				tbody
					tr(v-for="pkg in katluxPackages" :key="pkg.name")
						td
							code {{ pkg.name }}
						td {{ pkg.category }}
						td {{ pkg.description }}
						td
							code {{ pkg.installCommand }}
		p.api-description #[strong Note:] Append #[code @alpha] to stay on the active alpha release channel. MCP packages are typically installed as devDependencies (#[code -D]); #[code @katlux/mcp-helper] automatically depends on #[code @katlux/mcp-core].

	KPanel.section-panel
		template(#header) 🤖 AI Assistant Integration & MCP Server (Optional)
		p If you use AI coding assistants (Cursor, Antigravity, Claude Desktop, Copilot, Windsurf), Katlux provides a modular 3-package #[strong Model Context Protocol (MCP)] suite hosted inside one process via #[code @katlux/mcp-core].
		p When you register #[code @katlux/mcp-core], #[code katlux-ai-init] co-installs and pins matching companion plugins (#[code @katlux/mcp-helper] for UI/providers/tokens and #[code @katlux/mcp-workflow] for #[code todo/] task management) over one shared RAM index — delivering substantial token savings per query without scanning workspace #[code node_modules]. See the full #[NuxtLink(to="/mcp") MCP Documentation] for package details.

		.info-banner.sub-section
			p #[strong Safe Two-Tier AI Architecture:]
			ul
				li #[strong Automatic on #[code nuxt dev] (Opt-in):] Syncs skill references to #[code .agents/skills/katlux-*] when enabled via #[code katluxToolkit: { autoAiReference: true }] in #[code nuxt.config.ts] (defaults to #[code false] to keep consumer repos untouched). User-edited files are protected by hash verification.
				li #[strong Explicit IDE Tooling (#[code katlux-ai-init]):] IDE configs (Cursor, VS Code) and #[code @katlux/mcp-core] registrations are opt-in and non-destructive.

		CodeBlock(lang="bash")
			pre.
				# Configure all IDEs (.agents, .cursor, .vscode):
				npx @katlux/toolkit@alpha katlux-ai-init --all

				# Or configure specific assistants:
				npx @katlux/toolkit@alpha katlux-ai-init --cursor
				npx @katlux/toolkit@alpha katlux-ai-init --vscode
				npx @katlux/toolkit@alpha katlux-ai-init --local
				npx @katlux/toolkit@alpha katlux-ai-init --continue
				npx @katlux/toolkit@alpha katlux-ai-init --cline

		KTabs.sub-tabs
			KTabItem(title="Cursor" :isOpen="true")
				p Configured via #[code npx @katlux/toolkit@alpha katlux-ai-init --cursor] or manually in #[code .cursor/mcp.json]:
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

			KTabItem(title="VS Code / GitHub Copilot")
				p Automatically configured via #[code npx @katlux/toolkit@alpha katlux-ai-init --vscode] (writes #[code .vscode/mcp.json], enables autostart in #[code .vscode/settings.json], and scaffolds local AI rules in #[code .continuerules], #[code .continue/mcpServers/katlux.yaml], #[code .clinerules], and #[code .github/copilot-instructions.md]). Or manually:
				CodeBlock(lang="json")
					pre.
						// .vscode/mcp.json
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

						// .vscode/settings.json
						{
						  "chat.mcp.autostart": "newAndOutdated",
						  "chat.mcp.discovery.enabled": true
						}
				p.api-description #[strong Note:] VS Code boots MCP servers on demand when sending prompts in Copilot (requires #[strong Agent Mode] and #[strong Workspace Trust]). To verify or connect immediately, use #[code MCP: List Servers] from the Command Palette.

			KTabItem(title="Antigravity / Agentic IDEs")
				p Automatically configured by #[code katlux-ai-init] in #[code .agents/mcp_config.json]. In your User Rules, configure the agent context:
				CodeBlock(lang="markdown")
					pre.
						&lt;RULE[AGENTS.md]&gt;
						# Agent Context and Guidelines
						This file serves as the main entry point for AI agents to understand the workspace structure and guidelines:
						- [Project Rules](.agents/rules/rules.md)
						- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)
						&lt;/RULE[AGENTS.md]&gt;

			KTabItem(title="Claude Desktop")
				p Add the Katlux MCP Core host and pinned companion plugins to your #[code claude_desktop_config.json] (include #[code cwd] when launching from #[code $HOME] or #[code /]):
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
						      ]
						    }
						  }
						}

	KPanel.section-panel
		template(#header) 📋 Optional Opt-In: AI Workflow & Task Manager (@katlux/mcp-workflow)
		p Want schema-enforced AI task management (#[code todo/tasks/], #[code todo/INDEX.md], acceptance close-gates, and #[code doctor --repair]) inside any project — even non-Katlux repos?
		p Install #[code @katlux/mcp-workflow@alpha] separately as an opt-in devDependency. Once installed, #[code @katlux/mcp-core] automatically mounts #[code katlux_workflow_init], #[code katlux_workflow_task], and #[code katlux_workflow_inspect] into the same single MCP server.
		CodeBlock(lang="bash")
			pre.
				npm install -D @katlux/mcp-workflow@alpha
		p
			NuxtLink.dev-link(to="/mcp/workflow") Explore @katlux/mcp-workflow Guide

	KPanel.section-panel
		template(#header) 🛠️ Developer Guide & Contributing
		p For advanced monorepo development, creating custom presets, or contributing to Katlux:
		p
			NuxtLink.dev-link(to="/developers") 📖 View Developer Guide
</template>

<script lang="ts" setup>
// Installation page comparing Quick Start, Production setup, and all available packages
interface IKatluxPackageInfo {
	name: string
	category: string
	description: string
	installCommand: string
}

const katluxPackages: IKatluxPackageInfo[] = [
	{
		name: '@katlux/toolkit',
		category: 'Core',
		description: 'Core Nuxt module, UI toolkit, components, composables, and default preset',
		installCommand: 'npm install @katlux/toolkit@alpha',
	},
	{
		name: '@katlux/providers',
		category: 'Core',
		description: 'Data providers, 7-tier client/server caching, AEAD & searchable encryption',
		installCommand: 'npm install @katlux/providers@alpha',
	},
	{
		name: '@katlux/preset-modern',
		category: 'Preset',
		description: 'Modern design preset and styling variables for Katlux components',
		installCommand: 'npm install @katlux/preset-modern@alpha',
	},
	{
		name: '@katlux/preset-dark',
		category: 'Preset',
		description: 'Sleek Dark Mode design preset and styling variables',
		installCommand: 'npm install @katlux/preset-dark@alpha',
	},
	{
		name: '@katlux/block-charts',
		category: 'Block',
		description: 'Pre-built charting block components for Katlux toolkit',
		installCommand: 'npm install @katlux/block-charts@alpha',
	},
	{
		name: '@katlux/block-ecommerce',
		category: 'Block',
		description: 'Pre-built eCommerce block components for Katlux toolkit',
		installCommand: 'npm install @katlux/block-ecommerce@alpha',
	},
	{
		name: '@katlux/mcp-core',
		category: 'AI / MCP',
		description: 'Model Context Protocol (MCP) server host, plugin loader, and workspace introspection engine',
		installCommand: 'npm install -D @katlux/mcp-core@alpha',
	},
	{
		name: '@katlux/mcp-helper',
		category: 'AI / MCP',
		description: 'Katlux UI & DataProvider MCP tools plugin (depends on @katlux/mcp-core)',
		installCommand: 'npm install -D @katlux/mcp-helper@alpha',
	},
	{
		name: '@katlux/mcp-workflow',
		category: 'AI / MCP',
		description: 'Optional schema-enforced AI task & workflow MCP plugin for @katlux/mcp-core',
		installCommand: 'npm install -D @katlux/mcp-workflow@alpha',
	},
]
</script>

<style lang="scss" scoped>
.installation-page {
	padding-bottom: var(--gap-lg, 2rem);

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}

	:not(pre) > code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.2rem 0.4rem;
		border-radius: var(--border-radius-sm, 4px);
		font-family: var(--font-family-mono, monospace);
		font-size: 0.9em;
	}

	.section-panel {
		margin-top: 2rem;
	}

	.table-scroll {
		overflow-x: auto;
		margin: 1rem 0;
	}

	.sub-section {
		margin-top: 1.5rem;
	}

	.sub-tabs {
		margin-top: 1rem;
	}

	.dev-link {
		color: var(--link-color, var(--primary-500, #2563eb));
		font-weight: 500;
		text-decoration: none;

		&:hover {
			text-decoration: underline;
			color: var(--link-hover-color, var(--primary-700, #1d4ed8));
		}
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