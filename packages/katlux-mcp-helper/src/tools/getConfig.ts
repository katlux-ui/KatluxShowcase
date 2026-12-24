import type { IConfigSectionSpec, IGetConfigArgs, IMcpToolResult, ITopicGuideSpec } from '@katlux/mcp-helper/types'

/**
 * Individual section configs registered into the global `app.config.ts` schema
 * to avoid duplicating configuration definitions across sections.
 */
export const PROJECT_CONFIG_SECTIONS: Record<'presets' | 'providers', IConfigSectionSpec> = {
	presets: {
		id: 'presets',
		appConfigKey: 'katluxToolkit',
		description: 'Preset selection and available preset list registered in global app.config.ts.',
		fields: {
			activePreset: 'string | string[] — Active preset name or priority stack (e.g. ["dark", "modern"])',
			presetList: 'Array<{ name: string; value: string | string[] }> — Available presets for runtime switching'
		},
		example: {
			presetList: [
				{ name: 'Default', value: 'default' },
				{ name: 'Modern', value: 'modern' },
				{ name: 'Dark', value: 'dark' },
				{ name: 'Dark over Modern', value: ['dark', 'modern'] }
			],
			activePreset: ['dark', 'modern']
		}
	},
	providers: {
		id: 'providers',
		appConfigKey: 'katluxProviders',
		description:
			'Project-level DataProvider defaults registered in global app.config.ts (or via setGlobalDataProviderConfig).',
		fields: {
			locale:
				'string — Project-level default locale for ADataProvider (Tier 2: instance locale -> project config -> $i18n.locale -> undefined)'
		},
		example: {
			locale: 'en-US'
		}
	}
}

export function getGlobalAppConfig(): Record<string, unknown> {
	const appConfig: Record<string, unknown> = {}
	for (const section of Object.values(PROJECT_CONFIG_SECTIONS)) {
		appConfig[section.appConfigKey] = section.example
	}
	return appConfig
}

const NUXT_CONFIG_EXAMPLE = `export default defineNuxtConfig({
	// Place '@nuxtjs/i18n' BEFORE '@katlux/toolkit' when using custom locales/translations
	modules: ['@nuxtjs/i18n', '@katlux/toolkit'],
	katluxToolkit: {
		// Opt-in dev-mode sync of .agents/skills/katlux-* (default false: zero side-effects)
		autoAiReference: false
	},
	runtimeConfig: {
		public: {
			katluxToolkit: {
				template: 'default',
				templatesDir: '~/templates'
			}
		}
	}
})`

const APP_CONFIG_EXAMPLE = `export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark Mode', value: 'dark' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] }
		],
		// Leftmost preset has highest priority: dark -> modern -> default
		activePreset: ['dark', 'modern']
	},
	katluxProviders: {
		// Tier 2 default locale (instance option -> app.config.ts -> $i18n.locale -> undefined)
		locale: 'en-US'
	}
})`

const TOPIC_GUIDES: Record<string, ITopicGuideSpec> = {
	packages: {
		topic: 'packages',
		title: 'Katlux Package Selection & Installation',
		summary:
			'Katlux packages are published under the @alpha dist-tag. Install @katlux/toolkit@alpha and @katlux/providers@alpha as core runtime dependencies, plus optional presets, blocks, and @katlux/mcp-* devDependencies.',
		packages: [
			{
				name: '@katlux/toolkit',
				version: '0.1.1-alpha.149',
				description: 'Core Nuxt module, K* UI components, composables, presets, and CLI tools',
				installCommand: 'npm install @katlux/toolkit@alpha'
			},
			{
				name: '@katlux/providers',
				version: '0.1.1-alpha.136',
				description: 'Flat/tree client & API server DataProviders, caches, RequestQueue, and WebCrypto ciphers',
				installCommand: 'npm install @katlux/providers@alpha'
			},
			{
				name: '@katlux/preset-modern',
				version: '0.1.1-alpha.123',
				description: 'Modern design preset and CSS custom property palette',
				installCommand: 'npm install @katlux/preset-modern@alpha'
			},
			{
				name: '@katlux/preset-dark',
				version: '0.1.1-alpha.54',
				description: 'Token-only dark mode preset (stackable with modern via ["dark", "modern"])',
				installCommand: 'npm install @katlux/preset-dark@alpha'
			},
			{
				name: '@katlux/block-charts',
				version: '0.1.1-alpha.123',
				description: 'DataProvider-backed charting components (KLineChart, KBarChart, KPieChart, KHeatMap, etc.)',
				installCommand: 'npm install @katlux/block-charts@alpha'
			},
			{
				name: '@katlux/block-ecommerce',
				version: '0.1.1-alpha.123',
				description: 'eCommerce block components (KProductList, KProductCard, KBulkActions)',
				installCommand: 'npm install @katlux/block-ecommerce@alpha'
			},
			{
				name: '@katlux/mcp-core',
				version: '0.1.0-alpha.28',
				description: 'Universal MCP host, AST/SQL/Git workspace indexer, katlux_batch, and plugin loader',
				installCommand: 'npm install -D @katlux/mcp-core@alpha'
			},
			{
				name: '@katlux/mcp-helper',
				version: '0.1.0-alpha.28',
				description: 'Katlux UI & DataProvider MCP plugin (auto-installs @katlux/mcp-core)',
				installCommand: 'npm install -D @katlux/mcp-helper@alpha'
			},
			{
				name: '@katlux/mcp-workflow',
				version: '0.1.0-alpha.28',
				description: 'Optional todo/ task & workflow management plugin for @katlux/mcp-core',
				installCommand: 'npm install -D @katlux/mcp-workflow@alpha'
			}
		],
		commands: [
			'npm install @katlux/toolkit@alpha @katlux/providers@alpha',
			'npm install -D @katlux/mcp-helper@alpha'
		],
		notes: [
			'Always append @alpha when installing Katlux packages.',
			'Installing @katlux/mcp-helper@alpha automatically pulls in @katlux/mcp-core@alpha.'
		]
	},
	nuxt: {
		topic: 'nuxt',
		title: 'nuxt.config.ts & @nuxtjs/i18n Module Ordering',
		summary:
			'Register @katlux/toolkit in Nuxt modules. When configuring custom locales with @nuxtjs/i18n, declare "@nuxtjs/i18n" BEFORE "@katlux/toolkit" in the modules array.',
		rules: [
			'i18n Module Ordering (CRITICAL): @katlux/toolkit automatically installs @nuxtjs/i18n with a minimal English default if it is not already present in modules. To use custom locales or translation files, add "@nuxtjs/i18n" with your configuration BEFORE "@katlux/toolkit" in modules so the toolkit skips its default installation.',
			'autoAiReference: Defaults to false (zero unprompted files during nuxt dev). Set true only if you want automatic hash-protected skill syncing to .agents/skills/katlux-* during dev.',
			'Never copy monorepo development source aliases (packages/* -> src/) into consuming Nuxt apps.'
		],
		codeExample: {
			filename: 'nuxt.config.ts',
			language: 'typescript',
			code: NUXT_CONFIG_EXAMPLE
		},
		notes: [
			'Katlux components use nuxtApp.$t for user-facing labels and ARIA strings.',
			'For strict CSP, configure Content-Security-Policy headers via routeRules in nuxt.config.ts; KIcon sanitizes SVGs via SSR-safe sanitizeHtml().'
		]
	},
	app: {
		topic: 'app',
		title: 'app.config.ts Configuration',
		summary:
			'Configure active presets, preset switcher options, and project-level DataProvider locale defaults in app.config.ts.',
		rules: [
			'katluxToolkit.activePreset accepts a single preset name ("modern") or a leftmost-wins priority cascade array (["dark", "modern"]).',
			'katluxToolkit.presetList populates preset selection lists and runtime switching controls.',
			'katluxProviders.locale sets the Tier 2 project default locale for all ADataProvider instances (instance option -> app.config.ts / setGlobalDataProviderConfig -> $i18n.locale -> undefined).'
		],
		codeExample: {
			filename: 'app.config.ts',
			language: 'typescript',
			code: APP_CONFIG_EXAMPLE
		}
	},
	'zero-import': {
		topic: 'zero-import',
		title: 'Zero-Import Standard (Global Auto-Imports)',
		summary:
			'@katlux/toolkit globally registers K* UI components, C*/A* DataProvider/cache/queue/cipher classes, E* enums, and use* composables on both client and Nitro server.',
		rules: [
			'NEVER write top-level import statements for K* components (KDatatable, KModal, KButton, etc.), C* providers (CFlatClientDataProvider, CAPIFlatServerDataProvider, RequestQueue, CWebCryptoEncryptionProvider, etc.), or E* enums (ECacheStrategy, EDataFilterOperator, EEncryptionAlgorithm, EQueueStorage) in Vue SFC files.',
			'Toolkit composables (useDataProvider, useKatluxForm, useKatluxI18n, useVirtualDataset, useFilterLogic, useSortLogic, useDebounce, etc.) are auto-imported automatically.',
			'Nitro server routes also receive auto-imports for @katlux/providers server classes (CFlatServerDataProvider, CAPIFlatServerDataProvider, CNodeCryptoEncryptionProvider, etc.) and runtime enums.',
			'TypeScript interfaces/types (IDataFilter, IDataSort, IDataResult, ITreeNode, TDataRow, etc.) are exposed globally via katlux-providers-global.d.ts or can be imported explicitly with `import type { ... } from "@katlux/providers"` or `"@katlux/toolkit/types"`.'
		],
		codeExample: {
			filename: 'pages/users.vue',
			language: 'vue',
			code: `<template lang="pug">
KDatatable(:dataProvider="usersProvider" :visibleFields="['name', 'email']")
</template>

<script setup lang="ts">
// Zero-Import Standard: KDatatable & CAPIFlatServerDataProvider are auto-imported!
const usersProvider = new CAPIFlatServerDataProvider({ apiUrl: '/api/users' })
</script>`
		}
	},
	conventions: {
		topic: 'conventions',
		title: 'Pug, SCSS, Styling & Component Conventions',
		summary:
			'Katlux templates and styles follow strict Pug, tab-indented, CSS-variable, i18n, and accessibility conventions.',
		rules: [
			'Template Language & Indentation: Always use Pug (<template lang="pug">) indented with Tabs. Use `v-pre` on code blocks showing Mustache interpolation: `pre(v-pre) code {{ content }}`.',
			'Scoped SCSS & Zero Inline Styles: Never use inline `style="..."` attributes in templates. Put all styling in `<style lang="scss" scoped>` using semantic classes and Katlux CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--gap-md)`).',
			'Preset CSS Selectors: Scope preset overrides under `[data-preset~="<preset-name>"]` (space-separated attribute selector, never `*=`) and never use `!important`.',
			'No Deep Relative Imports: Use defined workspace/framework aliases (`#toolkit/composables/...`, `#toolkit/components/...`) instead of `../../../../`.',
			'Translation-First Labels: Use `t("...")` / `:aria-label="t(\'...\')"` for all user-facing strings and ARIA labels; avoid hardcoded English UI text or `|| ""` fallbacks.',
			'Accessibility & Testing: Implement WAI-ARIA roles, focus management, keyboard navigation, and companion unit/edge-case tests under `packages/<pkg>/tests/` (or consumer test suite).'
		],
		codeExample: {
			filename: 'components/CustomerPanel.vue',
			language: 'vue',
			code: `<template lang="pug">
KPanel
	template(#header) {{ t('Customers') }}
	KDatatable(:dataProvider="customersProvider" :aria-label="t('Customer list')")
</template>

<script setup lang="ts">
const { t } = useKatluxI18n()
const customersProvider = new CAPIFlatServerDataProvider({ apiUrl: '/api/customers' })
</script>

<style lang="scss" scoped>
.customer-panel {
	gap: var(--gap-md);
}
</style>`
		}
	},
	ai: {
		topic: 'ai',
		title: 'katlux-ai-init & MCP Workspace Setup',
		summary:
			'Bootstrap AI skills, AGENTS.md, and IDE MCP configurations (Cursor, VS Code Copilot, Antigravity) using `katlux-ai-init`.',
		commands: [
			'npx @katlux/toolkit@alpha katlux-ai-init --all          # Sync .agents/, Cursor, VS Code, and local AI configs',
			'npx @katlux/toolkit@alpha katlux-ai-init --cursor       # Configure .cursor/mcp.json and .cursorignore',
			'npx @katlux/toolkit@alpha katlux-ai-init --vscode       # Configure .vscode/mcp.json, .vscode/settings.json, and local AI rules',
			'npx @katlux/toolkit@alpha katlux-ai-init --local        # Configure Continue, Cline/Roo, and Copilot instructions with compact cheat card',
			'npx @katlux/toolkit@alpha katlux-ai-init --continue     # Configure .continuerules and .continue/mcpServers/katlux.yaml',
			'npx @katlux/toolkit@alpha katlux-ai-init --cline        # Configure .clinerules for Cline/Roo',
			'npx @katlux/toolkit@alpha katlux-ai-init --scripts      # Inject "ai:check" (and "tasks": "katlux-tasks" when @katlux/mcp-workflow is installed)',
			'npx katlux-tasks                                         # List open + in-progress tasks sorted by priority, milestone, ID',
			'npx katlux-tasks --milestones                            # Summarize active & archived task counts per milestone',
			'npx @katlux/toolkit@alpha katlux-ai-init --dry-run      # Preview without writing files',
			'npx @katlux/toolkit@alpha katlux-ai-init --force        # Overwrite locally modified skill and rule files',
			'npx @katlux/toolkit@alpha katlux-tokens --compare <baseline> <katlux>  # Side-by-side A/B token & LOC delta report'
		],
		files: [
			{ path: '.agents/skills/katlux-*', description: 'Modular Katlux skill references with hash protection' },
			{ path: 'AGENTS.md', description: 'Primary AI agent entry point and node_modules prohibition rules' },
			{ path: '.agents/rules/rules.md', description: 'Project development and verification standards' },
			{ path: '.cursor/mcp.json', description: 'Cursor MCP server entry pinning @katlux/mcp-core and companion plugins via npx -p + --plugin' },
			{ path: '.vscode/mcp.json', description: 'VS Code Copilot stdio server entry ("servers" schema) with pinned companion plugins' },
			{ path: '.continuerules', description: 'Always-on compact Katlux Local AI Cheat Card for Continue' },
			{ path: '.continue/mcpServers/katlux.yaml', description: 'Continue workspace MCP server YAML entry' },
			{ path: '.clinerules', description: 'Always-on compact Katlux Local AI Cheat Card for Cline/Roo' },
			{ path: '.github/copilot-instructions.md', description: 'Always-on compact Katlux Local AI Cheat Card for Copilot BYOK/Ollama' }
		],
		notes: [
			'Register ONE MCP host entry (katlux-mcp-core) co-installed and pinned via npx -p with @katlux/mcp-helper and @katlux/mcp-workflow and wired with --plugin flags; Core never scans workspace cwd/node_modules.',
			'Global desktop MCP hosts spawned from $HOME or / must include "cwd": "/abs/path/to/project".',
			'Tune output size via env KATLUX_MCP_BUDGET=compact|balanced|max (default: balanced), or set KATLUX_MCP_MODE=local for flat tool schemas + compact output tailored to 7B-32B local models.',
			'When using @katlux/mcp-workflow, add "tasks": "katlux-tasks" to package.json for human CLI inspection; keep AI agents on katlux_workflow_inspect (list, get, milestones, archive, doctor) instead of reading todo/** directly.'
		]
	}
}

const TOPIC_ALIASES: Record<string, string> = {
	'': 'overview',
	all: 'overview',
	overview: 'overview',
	project: 'overview',
	package: 'packages',
	packages: 'packages',
	install: 'packages',
	deps: 'packages',
	dependencies: 'packages',
	nuxt: 'nuxt',
	'nuxt.config': 'nuxt',
	'nuxt.config.ts': 'nuxt',
	modules: 'nuxt',
	i18n: 'nuxt',
	'@nuxtjs/i18n': 'nuxt',
	app: 'app',
	'app.config': 'app',
	'app.config.ts': 'app',
	presets: 'presets',
	preset: 'presets',
	katluxtoolkit: 'presets',
	providers: 'providers',
	provider: 'providers',
	katluxproviders: 'providers',
	'zero-import': 'zero-import',
	'zero-imports': 'zero-import',
	zeroimport: 'zero-import',
	'auto-import': 'zero-import',
	'auto-imports': 'zero-import',
	imports: 'zero-import',
	conventions: 'conventions',
	convention: 'conventions',
	pug: 'conventions',
	scss: 'conventions',
	style: 'conventions',
	styles: 'conventions',
	standards: 'conventions',
	coding: 'conventions',
	ai: 'ai',
	'ai-init': 'ai',
	'katlux-ai-init': 'ai',
	mcp: 'ai',
	ide: 'ai',
	setup: 'overview'
}

function buildConfigOverviewPayload() {
	const appConfig = getGlobalAppConfig()
	return {
		topic: 'overview',
		domain: 'config',
		title: 'Katlux Project Configuration (nuxt.config.ts & app.config.ts)',
		summary:
			'Global Katlux configuration spans nuxt.config.ts (modules, i18n ordering, autoAiReference, runtimeConfig) and app.config.ts (katluxToolkit presets & katluxProviders locale).',
		registeredSections: Object.keys(PROJECT_CONFIG_SECTIONS),
		projectConfiguration: {
			'nuxt.config.ts': {
				modules: ['@nuxtjs/i18n', '@katlux/toolkit'],
				i18nOrderingRule:
					"Add '@nuxtjs/i18n' BEFORE '@katlux/toolkit' in modules when using custom locales; otherwise @katlux/toolkit auto-installs a minimal English default.",
				katluxToolkit: { autoAiReference: false },
				runtimeConfig: { public: { katluxToolkit: { template: 'default', templatesDir: '~/templates' } } }
			},
			'app.config.ts': appConfig
		},
		zeroImportSummary:
			'K* components, C*/A* DataProviders/caches/ciphers, E* enums, and use* composables are globally auto-imported in Vue SFCs and Nitro server routes.',
		aiSetupCommand: 'npx @katlux/toolkit@alpha katlux-ai-init --all',
		availableTopics: ['overview', 'nuxt', 'app', 'presets', 'providers', 'i18n', 'packages', 'zero-import', 'conventions', 'ai']
	}
}

function buildInitOverviewPayload() {
	return {
		topic: 'overview',
		domain: 'init',
		title: 'Katlux Project Initialization Checklist',
		summary:
			'End-to-end guide for initializing a Nuxt 3 + Katlux application: packages, nuxt.config.ts (with i18n ordering), app.config.ts, Zero-Import Standard, Pug/SCSS conventions, and katlux-ai-init.',
		steps: [
			{
				step: '1. Install Packages',
				detail: 'npm install @katlux/toolkit@alpha @katlux/providers@alpha (+ optional @katlux/preset-modern@alpha, @katlux/preset-dark@alpha, -D @katlux/mcp-helper@alpha)'
			},
			{
				step: '2. Configure nuxt.config.ts & i18n Ordering',
				detail: "Add '@katlux/toolkit' to modules. If using custom locales, place '@nuxtjs/i18n' BEFORE '@katlux/toolkit' in modules."
			},
			{
				step: '3. Configure app.config.ts',
				detail: 'Set katluxToolkit.presetList, katluxToolkit.activePreset (string or cascade array), and katluxProviders.locale.'
			},
			{
				step: '4. Follow Zero-Import & Pug/SCSS Conventions',
				detail: 'Never import K* components, C* providers, or E* enums in Vue SFCs. Use <template lang="pug"> with Tabs, <style lang="scss" scoped>, var(--token), and t("...") labels.'
			},
			{
				step: '5. Initialize AI & MCP Context',
				detail: 'Run `npx @katlux/toolkit@alpha katlux-ai-init --all` to generate .agents/skills/, AGENTS.md, and IDE MCP configs.'
			}
		],
		nuxtConfigSnippet: NUXT_CONFIG_EXAMPLE,
		appConfigSnippet: APP_CONFIG_EXAMPLE,
		availableTopics: ['packages', 'nuxt', 'app', 'i18n', 'zero-import', 'conventions', 'ai', 'presets', 'providers']
	}
}

/**
 * Resolves `config:<topic>` and `init:<topic>` queries using shared configuration
 * and initialization specifications.
 */
export function handleConfigOrInitQuery(args: IGetConfigArgs): IMcpToolResult {
	const domain = args.domain ?? 'config'
	const rawTarget = (args.target || '').trim().toLowerCase()
	const resolved = TOPIC_ALIASES[rawTarget]

	if (!resolved) {
		const validTopics = ['overview', 'packages', 'nuxt', 'app', 'i18n', 'presets', 'providers', 'zero-import', 'conventions', 'ai']
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `${domain === 'init' ? 'Initialization' : 'Configuration'} topic "${args.target}" not found. Available topics: ${validTopics.join(', ')}.`
				}
			]
		}
	}

	if (resolved === 'overview') {
		const payload = domain === 'init' ? buildInitOverviewPayload() : buildConfigOverviewPayload()
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }]
		}
	}

	if (resolved === 'presets' || resolved === 'providers') {
		const section = PROJECT_CONFIG_SECTIONS[resolved]
		const payload = {
			topic: resolved,
			section: section.id,
			registeredIn: 'app.config.ts',
			...section
		}
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }]
		}
	}

	const guide = TOPIC_GUIDES[resolved]
	if (guide) {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(guide, null, 2) }]
		}
	}

	return {
		content: [{ type: 'text' as const, text: JSON.stringify(buildConfigOverviewPayload(), null, 2) }]
	}
}

export function handleGetConfig(target: string, filter?: string): IMcpToolResult {
	return handleConfigOrInitQuery({ target, domain: 'config', filter })
}

export function handleGetInit(target: string, filter?: string): IMcpToolResult {
	return handleConfigOrInitQuery({ target, domain: 'init', filter })
}
