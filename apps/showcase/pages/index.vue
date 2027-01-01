<template lang="pug">
.page-home-introduction
	.hero-banner
		.ai-badge
			KatluxLogo.badge-icon(variant="icon" size="sm")
			span.ai-badge-text Optimized for AI-Assisted Engineering
		h1.hero-title
			KatluxLogo(variant="full" size="hero")
		p.hero-subtitle A robust, environment-agnostic ecosystem for #[strong Vue 3] and #[strong Nuxt 3], tailored for #[strong AI-assisted engineering]. Build and scale enterprise apps with component presetting, data providers, production-ready blocks, and optional Nuxt server-side features.
		KGrid(gap="1.5rem" justify="center" align="center" wrap="wrap")
			KButton(type="primary" href="/home/install" size="large") Install
			KButton(type="light" href="/home/getting-started" size="large") Getting Started
			KButton(type="light" href="/home/why-katlux" size="large") Why Katlux

	KGrid(direction="column" gap="2.5rem")
		//- AI-Tailored Highlights Section
		section.ai-optimized-section
			h2.section-heading Tailored for AI-Assisted Engineering
			p.section-subheading Katlux provides clear abstractions and structured tooling designed to use AI tokens and context windows more efficiently when building and maintaining interfaces in your project.

			.ai-features-grid
				KPanel.ai-feature-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-ai-mcp 🤖
							h3.pillar-title Model Context Protocol (MCP)
					p.pillar-desc Instead of pasting entire files into prompt context, #[code @katlux/mcp-core] + #[code @katlux/mcp-helper] let your AI assistant fetch exact component schemas, design tokens, and project slice introspection on-demand.
					ul.features-list
						li Single polymorphic query via #[code katlux_query]
						li Self-correction linting via #[code katlux_validate_code]
						li One-step setup via #[code npx @katlux/toolkit@alpha katlux-ai-init --vscode]

				KPanel.ai-feature-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-ai-tokens 📐
							h3.pillar-title Token-Efficient AI References
					p.pillar-desc Installable reference files give your AI assistant compact, modular cheatsheets that keep context consumption low and prevent context window exhaustion.
					ul.features-list
						li Quick install via #[code npx @katlux/toolkit@alpha katlux-ai-init]
						li Modular reference at #[code .agents/skills/]
						li Low token overhead per interaction

				KPanel.ai-feature-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-ai-design ⚡
							h3.pillar-title Consistent, Reusable Patterns
					p.pillar-desc Predictable interfaces across all components help AI assistants generate working code on the first attempt without burning tokens on trial-and-error corrections.
					ul.features-list
						li Unified #[code ADataProvider] for all data-driven components
						li Clean separation of styling presets from markup
						li Uniform event names and v-model bindings

		//- Core Pillars Section
		section.pillars-section
			h2.section-heading The Three Core Pillars
			p.section-subheading Katlux decouples visual styling, data handling, and page building into three distinct layers.

			.pillars-grid
				//- Pillar 1: Presetting
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-presetting 🎨
							h3.pillar-title Component Presets
					p.pillar-desc Presetting separates the visual design layer of a component from its markup and controller code. Define global styles, custom template overrides, and design tokens to restyle components at runtime.
					ul.features-list
						li CSS Custom Properties (Design Tokens)
						li Multi-theme presets (e.g. Modern vs Default)
						li Dynamic template resolution
					template(#footer)
						KGrid(justify="end")
							KButton(type="primary" href="/presetting" size="medium") Explore Presets

				//- Pillar 2: Providers
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-providers 🔄
							h3.pillar-title Data & Cache Providers
					p.pillar-desc Providers manage network operations, server-side pagination, querying, filtering, and cross-tab/indexedDB state. Hook standard client or server data providers into components.
					ul.features-list
						li Flat & Tree API DataProviders
						li Caching with 6 customizable strategies
						li Automated query generation & deduplication
					template(#footer)
						KGrid(justify="end")
							KButton(type="success" href="/providers" size="medium") Explore Providers

				//- Pillar 3: Blocks
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-blocks 🧱
							h3.pillar-title Layout Blocks
					p.pillar-desc Blocks are ready-made, pre-composed sections engineered for common business routines. Copy-paste pre-built charts or e-commerce lists to build functional layouts in seconds.
					ul.features-list
						li Interactive Chart blocks
						li E-Commerce Product list compositions
						li Scalable & responsive dashboard components
					template(#footer)
						KGrid(justify="end")
							KButton(type="info" href="/blocks" size="medium") Explore Blocks

		//- Architecture Details
		section.architecture-section
			KPanel(title="Architecture Overview" :noGap="false")
				template(#header)
					.section-header-wrap
						h2.inner-panel-title Ecosystem Architecture
						p.inner-panel-sub How Presets, Providers, and Blocks fit together in a Katlux app.
				KAccordion(:multiOpen="false")
					KAccordionItem(title="🎨 How Component Presetting Works" :isOpen="true")
						p Katlux components read the active preset configured in #[code createKatlux()] (Vue 3) or #[code app.config.ts] (Nuxt 3), or switched at runtime via #[code useKatluxPreset()]. Styling is driven by dynamic CSS Custom Properties (Design Tokens) structured as HSL values.
						KTabs
							KTabItem(title="Vue 3 (Vite)" :isOpen="true")
								CodeBlock(lang="typescript")
									pre(v-pre).
										// src/main.ts
										app.use(createKatlux({
											katluxToolkit: {
												presetList: [
													{ name: 'Default', value: 'default' },
													{ name: 'Modern', value: 'modern' }
												],
												activePreset: 'modern'
											}
										}))
							KTabItem(title="Nuxt 3")
								CodeBlock(lang="typescript")
									pre(v-pre).
										// app.config.ts
										export default defineAppConfig({
											katluxToolkit: {
												presetList: [
													{ name: 'Default', value: 'default' },
													{ name: 'Modern', value: 'modern' }
												],
												activePreset: 'modern'
											}
										})
						p Under the hood, presets define variables mapped to root styles:
						CodeBlock(lang="scss")
							pre(v-pre).
								:root {
									--color-primary: hsl(var(--primary-h), var(--primary-s), var(--primary-l));
									--border-radius-md: var(--radius-base, 8px);
								}

					KAccordionItem(title="🏢 Multi-Tenant & White-Labeling Strategy")
						p Katlux's presetting is ideal for multi-tenant SaaS. A preset can swap not just CSS rules, but the #[strong entire template markup] dynamically. Use #[code useKatluxPreset()] to switch presets identically in Vue 3 and Nuxt 3 (adding automatic #[code useAppConfig()], #[code useState()], and SSR cookie sync under Nuxt).
						CodeBlock(lang="typescript")
							pre(v-pre).
								// Works identically in Vue 3 and Nuxt 3
								const { setPreset } = useKatluxPreset()

								function switchTenantPreset(presetName: string | string[]) {
									setPreset(presetName)
								}

					KAccordionItem(title="🔄 How Data Providers Bind & Cache")
						p Katlux uses the #[code ADataProvider] abstraction to manage data logic. Any data-consuming component (like a tree, combobox, or table) is bound to a provider, making it backend-agnostic. Providers automatically handle:
						ul.provider-features
							li #[strong Filtering & Sorting]: Real-time search debouncing and multiple sort directions.
							li #[strong Isomorphic Pagination]: Synchronizes current page parameters with URL search params.
							li #[strong 6 Caching Strategies]: Application, Session, Memory, LocalStorage, IndexedDB, and Cookie.
						CodeBlock(lang="typescript")
							pre(v-pre).
								import { CFlatClientDataProvider, ECacheStrategy } from '@katlux/providers'
								
								const userListProvider = new CFlatClientDataProvider({
									items: [],
									cacheStrategy: ECacheStrategy.IndexedDB, // Persists query results locally
									cacheLifetime: 300000                  // 5 minutes cache lifetime
								})

					KAccordionItem(title="🤖 Tooling for AI Assistants & MCP")
						p Katlux provides surgical tooling for AI assistants (GitHub Copilot in VS Code, Cursor, Antigravity, Claude Desktop). Through the modular #[code @katlux/mcp-core] host with its companion #[code @katlux/mcp-helper] and #[code @katlux/mcp-workflow] plugins, your AI assistant directly queries component props, design tokens, and project slices without polluting conversation context.

						h4 Automated IDE Setup
						p Run the CLI command in your project root to automatically generate pinned IDE MCP configurations and enable automatic startup settings for your IDE:
						CodeBlock(lang="bash")
							pre(v-pre).
								# Configure VS Code (creates .vscode/mcp.json & enables autostart in .vscode/settings.json)
								npx @katlux/toolkit@alpha katlux-ai-init --vscode

								# Or configure all IDEs (.vscode, .cursor, .agents)
								npx @katlux/toolkit@alpha katlux-ai-init --all

						h4 Manual Configuration (Pinned Companion Plugins)
						p Replace #[code &lt;version&gt;] with the exact matching version from your #[code package.json] or lockfile (or run #[code katlux-ai-init] above to pin it automatically):
						KTabs
							KTabItem(title="VS Code / GitHub Copilot" :isOpen="true")
								p 1. Create or update #[code .vscode/mcp.json]:
								CodeBlock(lang="json")
									pre(v-pre).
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
								p 2. To allow VS Code to start the server automatically upon chat requests, configure #[code .vscode/settings.json]:
								CodeBlock(lang="json")
									pre(v-pre).
										{
										  "chat.mcp.autostart": "newAndOutdated",
										  "chat.mcp.discovery.enabled": true
										}
								p.api-description #[strong Important:] VS Code launches MCP servers lazily when you send a prompt in Copilot (ensure #[strong Agent Mode] and #[strong Workspace Trust] are active). To verify or connect immediately, run #[code MCP: List Servers] from the Command Palette (#[kbd Ctrl+Shift+P] / #[kbd Cmd+Shift+P]).
							KTabItem(title="Cursor")
								p Add to #[code .cursor/mcp.json]:
								CodeBlock(lang="json")
									pre(v-pre).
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
							KTabItem(title="Claude Desktop")
								p Add to your #[code claude_desktop_config.json] (include #[code cwd] when launching from #[code $HOME] or #[code /]):
								CodeBlock(lang="json")
									pre(v-pre).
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

						h4 Available MCP Tools
						ul.provider-features
							li #[code katlux_query]: Polymorphic query for components (#[code component:KModal]), props, tokens (#[code token:color]), icons, and provider types.
							li #[code katlux_validate_code]: Real-time AST validation for Pug templates and Vue SFCs, diagnosing incorrect props, missing providers, or hardcoded styles.
							li #[code katlux_inspect_project]: Surgical codebase introspection (component usage, routing slices, SQL schemas) without scanning entire folders.
							li #[code katlux_scaffold]: Boilerplate generator for components, presets, provider classes, and page architecture patterns.
							li #[code katlux_batch]: Executes multiple MCP tool calls in a single round-trip to minimize prompt tokens.
</template>

<script lang="ts" setup>
// Introduction page for Katlux Showcase
</script>

<style lang="scss" scoped>
.page-home-introduction {
	padding-bottom: var(--gap-xl, 3rem);
	max-width: 1200px;
	width: 100%;
	margin: 0 auto;
	box-sizing: border-box;
	overflow-x: hidden;
	min-width: 0;

	.hero-banner {
		text-align: center;
		padding: 4rem 2rem;
		background-color: var(--panel-bg-default);
		border-radius: var(--border-radius-lg, 16px);
		margin-bottom: 3.5rem;
		border: 1px solid var(--border-color-light);
		box-shadow: var(--shadow-sm);

		.ai-badge {
			display: inline-flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.35rem 0.85rem;
			background: var(--neutral-100, #f3f4f6);
			border: 1px solid var(--border-color-light, #e5e7eb);
			border-radius: 9999px;
			margin-bottom: 1.5rem;
			box-shadow: var(--shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.05));

			.badge-icon {
				height: 16px;
				width: 16px;
			}

			.ai-badge-text {
				font-size: 0.825rem;
				font-weight: 600;
				letter-spacing: 0.025em;
				color: var(--font-color-primary, #374151);
				text-transform: uppercase;
			}
		}

		.hero-title {
			display: flex;
			align-items: center;
			justify-content: center;
			margin: 0 auto 1.5rem;
		}

		.hero-subtitle {
			font-size: 1.25rem;
			line-height: 1.6;
			color: var(--font-color-secondary, #4b5563);
			max-width: 800px;
			margin: 0 auto 2.5rem auto;

			strong {
				color: var(--primary-600, #2563eb);
			}
		}

		@media (max-width: 768px) {
			padding: 2rem 1rem;
			margin-bottom: 2rem;

			.hero-title {
				font-size: 2rem;
			}

			.hero-subtitle {
				font-size: 1rem;
				margin-bottom: 1.5rem;
			}
		}
	}

	.section-heading {
		font-size: 2rem;
		font-weight: 700;
		color: var(--font-color-heading, #111827);
		margin-bottom: 0.5rem;
		text-align: center;

		@media (max-width: 768px) {
			font-size: 1.4rem;
		}
	}

	.section-subheading {
		font-size: 1.05rem;
		color: var(--font-color-secondary, #6b7280);
		margin-bottom: 2.5rem;
		text-align: center;
		max-width: 600px;
		margin-left: auto;
		margin-right: auto;

		@media (max-width: 768px) {
			font-size: 0.95rem;
			margin-bottom: 1.5rem;
		}
	}

	.ai-features-grid,
	.pillars-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 2rem;
		width: 100%;
		box-sizing: border-box;
		min-width: 0;

		> * {
			min-width: 0; // prevent grid cell overflow
			overflow: hidden;
		}

		@media (max-width: 768px) {
			grid-template-columns: 1fr;
			gap: 1.25rem;
		}
	}

	.ai-feature-card,
	.pillar-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
		border: 1px solid var(--border-color-light, #e5e7eb);
		border-radius: var(--border-radius-lg, 16px);
		background-color: var(--background-color, #fff);

		&:hover {
			transform: translateY(-5px);
			box-shadow: var(--shadow-xl, 0 20px 25px -5px rgba(0, 0, 0, 0.1));
			border-color: var(--primary-300, #c4b5fd);
		}

		.pillar-header {
			display: flex;
			align-items: center;
			gap: 1rem;
		}

		.pillar-icon {
			font-size: 1.75rem;
			width: 48px;
			height: 48px;
			display: flex;
			align-items: center;
			justify-content: center;
			border-radius: 12px;

			&.theme-bg-presetting {
				background-color: #f3e8ff;
				color: #9333ea;
			}
			&.theme-bg-providers {
				background-color: #dcfce7;
				color: #16a34a;
			}
			&.theme-bg-blocks {
				background-color: #e0f2fe;
				color: #0284c7;
			}
			&.theme-bg-ai-mcp {
				background-color: #eff6ff;
				color: #2563eb;
			}
			&.theme-bg-ai-tokens {
				background-color: #fef3c7;
				color: #d97706;
			}
			&.theme-bg-ai-design {
				background-color: #fdf2f8;
				color: #db2777;
			}
		}

		.pillar-title {
			margin: 0;
			font-size: 1.35rem;
			font-weight: 700;
			color: var(--font-color-heading, #111827);
		}

		.pillar-desc {
			font-size: 0.95rem;
			line-height: 1.6;
			color: var(--font-color-primary, #374151);
			margin-bottom: 1.25rem;
			flex: 1;
		}

		.features-list {
			list-style-type: none;
			padding: 0;
			margin: 0 0 1.5rem 0;

			li {
				position: relative;
				padding-left: 1.5rem;
				margin-bottom: 0.5rem;
				font-size: 0.9rem;
				color: var(--font-color-secondary, #4b5563);

				&::before {
					content: "✓";
					position: absolute;
					left: 0;
					color: var(--success-color, #10b981);
					font-weight: bold;
				}
			}
		}
	}

	.architecture-section {
		margin-top: 4rem;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		overflow: hidden;

		.section-header-wrap {
			margin-bottom: 0.5rem;

			.inner-panel-title {
				margin: 0 0 0.25rem 0;
				font-size: 1.5rem;
				font-weight: 700;
				color: var(--font-color-heading, #111827);
			}

			.inner-panel-sub {
				margin: 0;
				font-size: 0.95rem;
				color: var(--font-color-secondary, #6b7280);
			}
		}

		p {
			line-height: 1.6;
			color: var(--font-color-primary, #374151);
			margin-bottom: 1.5rem;
		}

		.provider-features {
			margin-bottom: 1rem;
			padding-left: 1.5rem;
		}
	}
}
</style>
