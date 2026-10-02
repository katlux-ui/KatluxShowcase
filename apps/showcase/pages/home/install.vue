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
					p Install the toolkit, providers, presets, and any block collections you need:
					CodeBlock(lang="bash")
						pre.
							npm install @katlux/toolkit@alpha @katlux/providers@alpha @katlux/preset-modern@alpha @katlux/block-ecommerce@alpha @katlux/block-charts@alpha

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
		template(#header) 🤖 AI Assistant Integration & MCP Server (Optional)
		p If you use AI coding assistants (Cursor, Antigravity, Claude, Copilot, Windsurf), Katlux provides both modular AI skill files and a high-performance #[strong Model Context Protocol (MCP)] server.
		p The MCP server gives your assistant surgical, on-demand tool access to component APIs, exact SVG icons, design tokens, and self-correction code validation — saving 90%+ tokens per query.

		CodeBlock(lang="bash")
			pre.
				npx @katlux/toolkit katlux-add-ref

		p Running #[code katlux-add-ref] installs the Katlux skills at #[code .agents/skills/katlux-*] and #[strong auto-configures the Katlux MCP server] for Cursor, Antigravity, and VS Code automatically.

		.info-banner.sub-section
			p #[strong Zero Manual Config:] The command automatically writes or updates #[code .cursor/mcp.json], #[code .agents/mcp_config.json], and #[code .vscode/mcp.json] with zero manual editing required.

		KTabs.sub-tabs
			KTabItem(title="Cursor (Zero-Config)" :isOpen="true")
				p Automatically configured by #[code katlux-add-ref]. To manually register the MCP server, add to #[code .cursor/mcp.json]:
				CodeBlock(lang="json")
					pre.
						{
						  "mcpServers": {
						    "katlux": {
						      "command": "npx",
						      "args": ["-y", "@katlux/mcp"]
						    }
						  }
						}

			KTabItem(title="Antigravity / Agentic IDEs")
				p Automatically configured by #[code katlux-add-ref] in #[code .agents/mcp_config.json]. In your User Rules, configure the agent context:
				CodeBlock(lang="markdown")
					pre.
						&lt;RULE[AGENTS.md]&gt;
						# Agent Context and Guidelines
						This file serves as the main entry point for AI agents to understand the workspace structure and guidelines:
						- [Project Rules](.agents/rules/rules.md)
						- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)
						&lt;/RULE[AGENTS.md]&gt;

			KTabItem(title="Claude Desktop")
				p Add the Katlux MCP server to your #[code claude_desktop_config.json]:
				CodeBlock(lang="json")
					pre.
						{
						  "mcpServers": {
						    "katlux": {
						      "command": "npx",
						      "args": ["-y", "@katlux/mcp"]
						    }
						  }
						}

			KTabItem(title="GitHub Copilot / VS Code")
				p Automatically configured in #[code .vscode/mcp.json]. You can also add instructions to #[code .github/copilot-instructions.md]:
				CodeBlock(lang="markdown")
					pre.
						# Katlux UI Guidelines
						Please refer to `AGENTS.md` and use the Katlux MCP tools for component APIs, styling tokens, and code validation.

	KPanel.section-panel
		template(#header) 🛠️ Developer Guide & Contributing
		p For advanced monorepo development, creating custom presets, or contributing to Katlux:
		p
			NuxtLink.dev-link(to="/developers") 📖 View Developer Guide
</template>

<script lang="ts" setup>
// Installation page comparing Quick Start and Production setup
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