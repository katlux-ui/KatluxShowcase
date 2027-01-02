<template lang="pug">
.installation-page
	h1 Installation
	p.api-description Katlux is built for #[strong Vue 3] and #[strong Nuxt 3]. Every component, preset, block, data provider, client cache, and locale works identically in both — and when you use Nuxt, you can also enable optional server-side (SSR &amp; Nitro) features.

	KTabs
		KTabItem(title="Vue 3 (Vite)" :isOpen="true")
			KGrid(direction="column" gap="lg")
				.info-banner
					p #[strong Zero-Boilerplate Vue 3 DX:] Two files (#[code vite.config.ts] + #[code main.ts]) give you auto-imported #[code K*] components, composables, #[code @katlux/providers] classes/enums, generated TypeScript declarations, SCSS mixins, and local #[code presets/] discovery.

				KPanel
					template(#header) 1. Create Project &amp; Install Packages
					CodeBlock(lang="bash")
						pre.
							npm create vite@latest my-katlux-app -- --template vue-ts
							cd my-katlux-app

							# Core toolkit
							npm install @katlux/toolkit@alpha

							# Optional ecosystem packages &amp; AI MCP helper
							npm install @katlux/providers@alpha @katlux/preset-modern@alpha @katlux/preset-dark@alpha @katlux/preset-flat@alpha @katlux/preset-glassmorphic@alpha @katlux/preset-old-school@alpha @katlux/block-charts@alpha @katlux/block-ecommerce@alpha
							npm install -D @katlux/mcp-helper@alpha

							# Optional: if your own SFCs use &lt;template lang="pug"&gt; or SCSS
							npm install -D pug sass

				KPanel
					template(#header) 2. Configure vite.config.ts
					p Register #[code katlux()] alongside #[code @vitejs/plugin-vue]. Pass installed presets or blocks via their #[code /vite] exports (or by package name string):
					CodeBlock(lang="typescript")
						pre.
							// vite.config.ts
							import { defineConfig } from 'vite'
							import vue from '@vitejs/plugin-vue'
							import katlux from '@katlux/toolkit/vite'
							import modern from '@katlux/preset-modern/vite'
							import dark from '@katlux/preset-dark/vite'
							import charts from '@katlux/block-charts/vite'
							import ecommerce from '@katlux/block-ecommerce/vite'

							export default defineConfig({
							  plugins: [
							    vue(),
							    katlux({
							      presets: [modern(), dark()],
							      blocks: [charts(), ecommerce()],
							      // Optional overrides (defaults shown):
							      // presetsDir: 'presets',               // auto-discovers presets/ or src/presets/
							      // srcDir: 'src',
							      // dts: 'src/katlux-auto-imports.d.ts', // set false to disable
							      // globalComponents: false,             // set true for dynamic &lt;component :is="'KButton'"&gt;
							      // autoImport: true,                    // auto-import K* components, composables &amp; providers
							      // injectBaseCss: true,                 // imports default preset CSS automatically
							      // injectMixins: true,                  // injects Katlux SCSS mixins into SFC styles
							      // autoAiReference: false               // opt-in .agents/skills/ sync on vite dev
							    })
							  ]
							})

				KPanel
					template(#header) 3. Configure main.ts (createKatlux)
					p Initialize Katlux using #[code createKatlux()] from #[code @katlux/toolkit/vue]. The #[code katluxToolkit] and #[code katluxProviders] configuration shape is identical to Nuxt's #[code app.config.ts]:
					CodeBlock(lang="typescript")
						pre.
							// src/main.ts
							import { createApp } from 'vue'
							import { createKatlux } from '@katlux/toolkit/vue'
							import modern from '@katlux/preset-modern/vue'
							import dark from '@katlux/preset-dark/vue'
							import charts from '@katlux/block-charts/vue'
							import ecommerce from '@katlux/block-ecommerce/vue'
							import App from './App.vue'

							const app = createApp(App)

							app.use(createKatlux({
							  katluxToolkit: {
							    presetList: [
							      { name: 'Default', value: 'default' },
							      { name: 'Modern', value: 'modern' },
							      { name: 'Dark', value: 'dark' }
							    ],
							    activePreset: 'modern',
							    locale: 'en'
							  },
							  katluxProviders: {
							    locale: 'en-US'
							  },
							  presets: [modern(), dark()],
							  blocks: [charts(), ecommerce()],
							  toastPortal: true // mounts KToastContainer in document.body (default: true)
							}))

							app.mount('#app')

				KPanel
					template(#header) 4. TypeScript Declarations (tsconfig.json)
					p #[code katlux()] writes #[code src/katlux-auto-imports.d.ts] with #[code GlobalComponents] and global declarations for auto-imported composables and #[code @katlux/providers] classes/enums. Include #[code src/**/*.d.ts] in your #[code tsconfig.json] (or #[code tsconfig.app.json]):
					CodeBlock(lang="json")
						pre.
							{
							  "compilerOptions": {
							    "target": "ES2022",
							    "module": "ESNext",
							    "moduleResolution": "bundler",
							    "strict": true,
							    "skipLibCheck": true
							  },
							  "include": [
							    "src/**/*.ts",
							    "src/**/*.d.ts",
							    "src/**/*.vue",
							    "src/katlux-auto-imports.d.ts"
							  ]
							}

				KPanel
					template(#header) 5. Optional vue-router &amp; vue-i18n Integration
					p Register #[code vue-router] and #[code vue-i18n] #[strong before] #[code createKatlux()] so Katlux auto-detects both:
					CodeBlock(lang="typescript")
						pre.
							// src/main.ts
							import { createApp } from 'vue'
							import { createRouter, createWebHistory, RouterLink } from 'vue-router'
							import { createI18n } from 'vue-i18n'
							import { createKatlux } from '@katlux/toolkit/vue'
							import App from './App.vue'

							const router = createRouter({
							  history: createWebHistory(),
							  routes: [{ path: '/', component: () => import('./views/HomeView.vue') }]
							})

							const i18n = createI18n({
							  legacy: false,
							  locale: 'de',
							  messages: { de: { 'No result': 'Keine Ergebnisse gefunden', 'Apply': 'Anwenden' } }
							})

							const app = createApp(App)
							app.use(router)
							app.use(i18n)

							app.use(createKatlux({
							  // Optional explicit overrides (auto-detected when registered above):
							  // linkComponent: RouterLink,
							  // i18n: { t: i18n.global.t, locale: i18n.global.locale },
							  katluxToolkit: { activePreset: 'modern', locale: 'de' }
							}))

							app.mount('#app')
					ul.detail-list
						li #[strong Links:] With #[code vue-router], #[code KBaseLink] (used by #[code KButton]) renders #[code RouterLink] (#[code :to]) for internal routes and #[code &lt;a :href&gt;] for external URLs. Without a router, it renders #[code &lt;a :href&gt;] directly.
						li #[strong Translations:] With #[code vue-i18n], #[code useKatluxI18n()] routes lookups to #[code $t] / #[code $i18n]. Without it, Katlux uses its 24 built-in LTR locales and #[code katluxToolkit.translations].

				KPanel
					template(#header) 6. Test Usage
					p Use Katlux components globally in your Vue SFCs with zero manual imports:
					CodeBlock(lang="vue")
						pre.
							&lt;template lang="pug"&gt;
							KButton(type="primary") Hello Katlux!
							&lt;/template&gt;

		KTabItem(title="Nuxt 3 (SSR)")
			KGrid(direction="column" gap="lg" align="stretch")
				.info-banner
					p #[strong Full-Stack Vue with Server-Side Features:] Using Katlux with Nuxt 3 gives you the complete Vue 3 toolkit plus SSR hydration (#[code useAsyncData]), Nitro API routes, server-side caches, Node.js encryption, and server-written #[code HttpOnly] cookies.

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
								template(#header) 3. Configure nuxt.config.ts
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
							KPanel
								template(#header) 1. Install Full Ecosystem
								p Install the toolkit, providers, presets, any block collections you need, plus the Katlux UI MCP Helper plugin (which brings #[code @katlux/mcp-core] automatically as its dependency):
								CodeBlock(lang="bash")
									pre.
										npm install @katlux/toolkit@alpha @katlux/providers@alpha @katlux/preset-modern@alpha @katlux/preset-dark@alpha @katlux/preset-flat@alpha @katlux/preset-glassmorphic@alpha @katlux/preset-old-school@alpha @katlux/block-ecommerce@alpha @katlux/block-charts@alpha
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

	KPanel.section-panel#compatibility
		template(#header) ⚖️ Vue 3 &amp; Nuxt 3 Compatibility
		p The entire UI, presetting, block, data provider, client caching, Web Crypto, and localization stack runs identically in both Vue 3 and Nuxt 3. When running on Nuxt (or a Node.js server), you additionally unlock server-side capabilities:
		.table-scroll
			table.api-table
				thead
					tr
						th Area
						th Vue 3 (Vite)
						th Nuxt 3 (adds SSR &amp; Nitro)
				tbody
					tr
						td #[strong Build &amp; Config]
						td #[code vite.config.ts] (#[code katlux()]) + #[code main.ts] (#[code createKatlux()])
						td #[code nuxt.config.ts] (#[code modules]) + #[code app.config.ts]
					tr
						td #[strong Preset State &amp; Switching]
						td #[code useKatluxPreset()] (via #[code KatluxContext], #[code data-preset], and browser cookie)
						td #[code useKatluxPreset()] (also synced with #[code useAppConfig()], #[code useState()], and SSR cookies)
					tr
						td #[strong Link Resolution]
						td #[code KBaseLink] renders #[code RouterLink] (#[code :to]) when #[code vue-router] is registered (or #[code linkComponent]), else #[code &lt;a :href&gt;]
						td #[code KBaseLink] renders #[code NuxtLink] (#[code :to]) for internal routes, #[code &lt;a :href&gt;] for external URLs
					tr
						td #[strong Internationalization]
						td #[code vue-i18n] (registered before #[code createKatlux()], or via #[code i18n] option) + 24 built-in LTR locales
						td #[code @nuxtjs/i18n] (declared before #[code @katlux/toolkit] in #[code modules]) + 24 built-in LTR locales
					tr
						td #[strong Provider Global Locale]
						td #[code katluxProviders.locale] in #[code createKatlux()] (or #[code setGlobalDataProviderConfig()])
						td #[code katluxProviders.locale] in #[code app.config.ts] (or #[code setGlobalDataProviderConfig()])
					tr
						td #[strong Auto-Imports &amp; Types]
						td Handled by #[code katlux()] (#[code src/katlux-auto-imports.d.ts])
						td Handled by Nuxt (#[code .nuxt/types/])
					tr
						td #[strong Local Presets &amp; Mixins]
						td Auto-discovered from #[code presets/] or #[code src/presets/] (#[code presetsDir])
						td Auto-discovered from #[code presets/] or #[code app/presets/]
					tr
						td #[strong Toast Portal &amp; Directives]
						td Registered by #[code createKatlux()] (#[code v-click-outside], #[code PresetResolver], #[code KToastContainer])
						td Registered by Nuxt runtime plugins (#[code toastPlugin.client.ts])
					tr
						td #[strong AI Reference Sync]
						td #[code katlux({ autoAiReference: true })] in #[code vite.config.ts]
						td #[code katluxToolkit: { autoAiReference: true }] in #[code nuxt.config.ts]
					tr
						td #[strong Server Features]
						td Connect API providers via #[code setAPIUrl()] to any backend; use client caches &amp; #[code CWebCryptoEncryptionProvider]
						td Adds Nitro #[code server/api/**] routes, #[code SSR: true] (#[code useAsyncData] hydration), #[code CServerSessionCache], #[code CApplicationCache], #[code CNodeCryptoEncryptionProvider], and server-written #[code HttpOnly] #[code CCookieCache]

		h3.sub-heading Package Entry Points
		.table-scroll
			table.api-table
				thead
					tr
						th Package
						th Vue 3 / Vite (#[code ./vite] &amp; #[code ./vue])
						th Nuxt 3 Module (#[code .])
				tbody
					tr
						td #[code @katlux/toolkit]
						td #[code katlux()] + #[code createKatlux()]
						td #[code modules: ['@katlux/toolkit']]
					tr
						td #[code @katlux/preset-modern]
						td #[code modern()]
						td #[code modules: ['@katlux/preset-modern']]
					tr
						td #[code @katlux/preset-dark]
						td #[code dark()]
						td #[code modules: ['@katlux/preset-dark']]
					tr
						td #[code @katlux/preset-flat]
						td #[code flat()]
						td #[code modules: ['@katlux/preset-flat']]
					tr
						td #[code @katlux/preset-glassmorphic]
						td #[code glassmorphic()]
						td #[code modules: ['@katlux/preset-glassmorphic']]
					tr
						td #[code @katlux/preset-old-school]
						td #[code oldSchool()]
						td #[code modules: ['@katlux/preset-old-school']]
					tr
						td #[code @katlux/block-charts]
						td #[code charts()]
						td #[code modules: ['@katlux/block-charts']]
					tr
						td #[code @katlux/block-ecommerce]
						td #[code ecommerce()]
						td #[code modules: ['@katlux/block-ecommerce']]

		h3.sub-heading Cross-Framework Preset Switching
		p Use #[code useKatluxPreset()] in shared code — it behaves identically in both Vue 3 and Nuxt 3 (avoid importing #[code useAppConfig()] or #[code #imports] in Vue 3 code):
		CodeBlock(lang="typescript")
			pre.
				const { activePreset, presetList, setPreset } = useKatluxPreset()

				// Single preset (falls back to default)
				setPreset('dark')

				// Stacked priority cascade (cyber-brand overrides modern, then default)
				setPreset(['cyber-brand', 'modern'])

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
		CodeBlock(lang="bash")
			pre.
				# Install everything (all runtime packages + AI/MCP devDependencies)
				npm install @katlux/toolkit@alpha @katlux/providers@alpha @katlux/preset-modern@alpha @katlux/preset-dark@alpha @katlux/preset-flat@alpha @katlux/preset-glassmorphic@alpha @katlux/preset-old-school@alpha @katlux/block-charts@alpha @katlux/block-ecommerce@alpha && npm install -D @katlux/mcp-core@alpha @katlux/mcp-helper@alpha @katlux/mcp-workflow@alpha

	KPanel.section-panel
		template(#header) 🤖 AI Assistant Integration &amp; MCP Server (Optional)
		p If you use AI coding assistants (Cursor, Antigravity, Claude Desktop, Copilot, Windsurf), Katlux provides a modular 3-package #[strong Model Context Protocol (MCP)] suite hosted inside one process via #[code @katlux/mcp-core].
		p When you register #[code @katlux/mcp-core], #[code katlux-ai-init] co-installs and pins matching companion plugins (#[code @katlux/mcp-helper] for UI/providers/tokens and #[code @katlux/mcp-workflow] for #[code todo/] task management) over one shared RAM index — delivering substantial token savings per query without scanning workspace #[code node_modules]. See the full #[NuxtLink(to="/mcp") MCP Documentation] for package details.

		.info-banner.sub-section
			p #[strong Safe Two-Tier AI Architecture:]
			ul
				li #[strong Automatic on dev (Opt-in):] Syncs skill references to #[code .agents/skills/katlux-*] when enabled via #[code katlux({ autoAiReference: true })] in #[code vite.config.ts] or #[code katluxToolkit: { autoAiReference: true }] in #[code nuxt.config.ts] (defaults to #[code false] to keep consumer repos untouched). User-edited files are protected by hash verification.
				li #[strong Explicit IDE Tooling (#[code katlux-ai-init]):] IDE configs (Cursor, VS Code) and #[code @katlux/mcp-core] registrations are opt-in and non-destructive.

		CodeBlock(lang="bash")
			pre.
				# Configure all IDEs (.agents, .cursor, .vscode), MCP plugins, and package.json scripts (ai:check, tasks):
				npx @katlux/toolkit@alpha katlux-ai-init --all --scripts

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
		template(#header) 📋 Optional Opt-In: AI Workflow &amp; Task Manager (@katlux/mcp-workflow)
		p Want schema-enforced AI task management (#[code todo/tasks/], #[code todo/INDEX.md], acceptance close-gates, and #[code doctor --repair]) inside any project — even non-Katlux repos?
		p Install #[code @katlux/mcp-workflow@alpha] separately as an opt-in devDependency. Once installed, #[code @katlux/mcp-core] automatically mounts #[code katlux_workflow_init], #[code katlux_workflow_task], and #[code katlux_workflow_inspect] into the same single MCP server.
		CodeBlock(lang="bash")
			pre.
				npm install -D @katlux/mcp-workflow@alpha
		p
			NuxtLink.dev-link(to="/mcp/workflow") Explore @katlux/mcp-workflow Guide

	KPanel.section-panel
		template(#header) 🛠️ Developer Guide &amp; Contributing
		p For advanced monorepo development, creating custom presets, or contributing to Katlux:
		p
			NuxtLink.dev-link(to="/developers") 📖 View Developer Guide
</template>

<script lang="ts" setup>
// Installation page presenting Vue 3 (Vite) and Nuxt 3 (SSR) as equal first-class targets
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
		description: 'Core Vue 3 / Vite plugin (./vite, ./vue) & Nuxt 3 module, UI components, composables, and default preset',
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
		name: '@katlux/preset-flat',
		category: 'Preset',
		description: 'Crisp, zero-elevation Flat design preset and styling variables',
		installCommand: 'npm install @katlux/preset-flat@alpha',
	},
	{
		name: '@katlux/preset-glassmorphic',
		category: 'Preset',
		description: 'Frosted-glass Glassmorphic design preset and styling variables',
		installCommand: 'npm install @katlux/preset-glassmorphic@alpha',
	},
	{
		name: '@katlux/preset-old-school',
		category: 'Preset',
		description: 'Classic, high-contrast Old-School design preset and styling variables',
		installCommand: 'npm install @katlux/preset-old-school@alpha',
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

	.sub-heading {
		margin: 1.5rem 0 0.5rem;
		font-size: 1.05rem;
		color: var(--font-color-heading);
	}

	.detail-list {
		margin: 0.75rem 0 0.5rem 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}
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
