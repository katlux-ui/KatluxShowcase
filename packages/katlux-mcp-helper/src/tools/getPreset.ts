import type {
	IBuiltinPresetSpec,
	IGetPresetArgs,
	IMcpToolResult,
	IPresetContractManifestEntry
} from '@katlux/mcp-helper/types'
import presetContractsData from '../data/preset-contracts.manifest.json' with { type: 'json' }

const BUILTIN_PRESETS: Record<string, IBuiltinPresetSpec> = {
	default: {
		name: 'default',
		package: '@katlux/toolkit',
		installCommand: null,
		kind: 'built-in-fallback',
		description:
			'Baseline built-in preset bundled with @katlux/toolkit. Always available as the final cascade fallback and evaluated synchronously via fast-path in usePresetComponent().',
		exampleConfig: {
			katluxToolkit: {
				presetList: [{ name: 'Default', value: 'default' }],
				activePreset: 'default'
			}
		}
	},
	modern: {
		name: 'modern',
		package: '@katlux/preset-modern',
		installCommand: 'npm install @katlux/preset-modern@alpha',
		kind: 'token-and-template',
		description:
			'Clean modern preset featuring CSS design tokens, gradients, smooth transitions, and enhanced component templates.',
		exampleConfig: {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Modern', value: 'modern' }
				],
				activePreset: 'modern'
			}
		}
	},
	dark: {
		name: 'dark',
		package: '@katlux/preset-dark',
		installCommand: 'npm install @katlux/preset-dark@alpha',
		kind: 'token-only',
		description:
			'Purely token-based dark mode preset (CSS variables only, zero component template overrides). Can run standalone or stacked on top of modern.',
		exampleConfig: {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Modern', value: 'modern' },
					{ name: 'Dark', value: 'dark' },
					{ name: 'Dark over Modern', value: ['dark', 'modern'] }
				],
				activePreset: ['dark', 'modern']
			}
		}
	},
	flat: {
		name: 'flat',
		package: '@katlux/preset-flat',
		installCommand: 'npm install @katlux/preset-flat@alpha',
		kind: 'token-only',
		description:
			'Minimalist Flat Design 2.0 preset with zero drop-shadow elevation, crisp 1px borders, bold solid color blocks, and subtle corner radii. In a monorepo workspace, run `npm run build -w @katlux/preset-flat && npm install` before building the consuming app.',
		exampleConfig: {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Flat', value: 'flat' }
				],
				activePreset: 'flat'
			}
		}
	},
	glassmorphic: {
		name: 'glassmorphic',
		package: '@katlux/preset-glassmorphic',
		installCommand: 'npm install @katlux/preset-glassmorphic@alpha',
		kind: 'token-only',
		description:
			'Translucent frosted glass preset with backdrop-filter blur, specular borders, and soft diffusion shadows. In a monorepo workspace, run `npm run build -w @katlux/preset-glassmorphic && npm install` before building the consuming app.',
		exampleConfig: {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Glassmorphic', value: 'glassmorphic' }
				],
				activePreset: 'glassmorphic'
			}
		}
	},
	'old-school': {
		name: 'old-school',
		package: '@katlux/preset-old-school',
		installCommand: 'npm install @katlux/preset-old-school@alpha',
		kind: 'token-only',
		description:
			'90s/Y2K retro desktop OS preset with beveled 3D inset/outset borders, square corners (border-radius: 0px), battleship gray surfaces, and classic navy/teal gradient title bars. In a monorepo workspace, run `npm run build -w @katlux/preset-old-school && npm install` before building the consuming app.',
		exampleConfig: {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Old-School', value: 'old-school' }
				],
				activePreset: 'old-school'
			}
		}
	}
}

const COMPONENT_INTEGRATION_NOTES: Record<string, string[]> = {
	KButton: [
		'Root tag uses <KBaseLink> (powered by resolveLinkComponent()): renders NuxtLink in Nuxt, RouterLink in Vue 3 with vue-router, an explicit linkComponent override from provideKatluxContext()/createKatlux(), or native <a> for external URLs and router-less Vue 3 apps.'
	],
	KTextbox: [
		'Expose focus() via defineExpose({ focus }) so parent controls (e.g. KComboboxList) and useKatluxForm().focusTarget() can focus without querying internal <input> nodes.'
	],
	KCombobox: [
		'Expose focus() via defineExpose({ focus }) on custom templates and use reactive prop bindings rather than querying single-root .$el.'
	],
	KModal: [
		'Render an element with :id="modalId" inside your custom KModal template so nested overlays (KDropdown, KContextMenu) teleport inside the modal top-layer <dialog> stacking context. Omitting it falls back safely to "body".'
	],
	KDatatable: [
		'Never copy-paste virtual scrolling math or slice queues. useKDatatableLogic owns useVirtualDataset and passes windowing, selection, and controlled pagination state/command handlers via templateProps (bindContainerRef, onScroll, displayRows, topSpacerHeight, bottomSpacerHeight, isRowSelected, toggleRow, handleSelectAll, setCurrentPage, setPageSize). Bind embedded KPagination in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without :dataProvider; custom presets may also emit @update:* events.'
	],
	KDataIterator: [
		'Never duplicate virtual windowing or selection caches. useKDataIteratorLogic owns useVirtualDataset (including itemHeight + gap pitch and grid columns) and passes windowing, selection, and controlled pagination state/command handlers via templateProps (bindContainerRef, onScroll, onKeyDownDown, onKeyDownUp, displayRows, pageRows, iteratorItems, setCurrentPage, setPageSize, setLayout). Bind embedded KPagination in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without :dataProvider; custom presets may also emit @update:* events.'
	],
	KLayout: [
		'KLayout.global.vue forwards all consumer slots dynamically (v-for="(_, slot) in $slots"). Custom presets can introduce arbitrary named slots (e.g. #toolbar, #statusbar, #banner, #right-drawer) without modifying @katlux/toolkit.'
	],
	KContextMenu: [
		'Bind @contextmenu="onContextMenu" directly and watch reactive focusRequestId to restore focus on intentional dismissals.'
	],
	KTooltip: [
		'Bind @mouseenter="showTooltip($event)" and @mouseleave="hideTooltip" on the trigger wrapper; omitting registerWrapperRef falls back safely to event.currentTarget.'
	],
	KCalendarMonth: [
		'Watch reactive focusRequestId and focusedDay props to focus the active day cell across any custom grid/table markup without DOM queries.'
	],
	KGantt: [
		'KGanttTimeline emits @timeline-panstart, @task-dragstart (with numeric wrapperWidth), and @task-click without .closest() DOM lookups.'
	],
	KTree: [
		'KTree passes reactive focusRequestId and isFocused to KTreeNodeItem so nodes focus their own ref cleanly.'
	]
}

const PRESET_TOPICS = ['overview', 'default', 'modern', 'dark', 'cascade', 'create', 'contracts'] as const

const TOPIC_ALIASES: Record<string, string> = {
	'': 'overview',
	all: 'overview',
	architecture: 'overview',
	overview: 'overview',
	builtin: 'builtin',
	'built-in': 'builtin',
	default: 'default',
	modern: 'modern',
	dark: 'dark',
	cascade: 'cascade',
	stack: 'cascade',
	priority: 'cascade',
	fallback: 'cascade',
	runtime: 'cascade',
	switching: 'cascade',
	create: 'create',
	custom: 'create',
	scaffold: 'create',
	workflow: 'create',
	base: 'create',
	'create-preset': 'create',
	'zero-copy': 'create',
	contracts: 'contracts',
	contract: 'contracts',
	list: 'contracts'
}

function buildOverviewPayload(contracts: Record<string, IPresetContractManifestEntry>) {
	return {
		topic: 'overview',
		title: 'Katlux Unified Preset Architecture',
		summary:
			'Katlux uses a unified preset system where every K* component has a *.global.vue wrapper delegating rendering via usePresetComponent(). Any preset can be token-only (CSS variables only) or selectively override specific components with automatic cascade fallback.',
		architectureRules: [
			'Unified Model: Katlux does not separate "token presets" from "template presets". A preset with only assets/css-variables.scss and no components/ folder is valid (e.g. @katlux/preset-dark).',
			'Zero-Copy Base Inheritance: When using --base=<base>, NEVER copy files, tokens, or components from the base preset. Inheritance is handled exclusively by activePreset priority array in app.config.ts (Nuxt) or createKatlux({ katluxToolkit }) (Vue 3).',
			'CSS Selector Scoping: Scope all custom CSS variables under [data-preset~="<preset-name>"] (space-separated attribute selector). Never use *= or !important.',
			'Auto-Discovery: Both @katlux/toolkit (Nuxt) and katlux() (Vite) automatically discover presets/<name>/assets/css-variables.scss (or .css) and presets/<name>/components/<Component>/<Component>.vue (case-sensitive).'
		],
		builtinPresets: Object.values(BUILTIN_PRESETS).map(p => ({
			name: p.name,
			package: p.package,
			kind: p.kind,
			installCommand: p.installCommand,
			description: p.description
		})),
		cascadeExample: {
			'app.config.ts': {
				katluxToolkit: {
					presetList: [
						{ name: 'Default', value: 'default' },
						{ name: 'Modern', value: 'modern' },
						{ name: 'Cyber Brand', value: ['cyber-brand', 'modern'] }
					],
					activePreset: ['cyber-brand', 'modern']
				}
			},
			resolutionOrder: ['cyber-brand (highest)', 'modern (base fallback)', 'default (built-in fallback)']
		},
		quickWorkflow: [
			'1. Scaffold token-only preset: npx @katlux/toolkit@alpha create-preset my-brand --base=modern (or katlux_scaffold kind="preset")',
			'2. Register activePreset: ["my-brand", "modern"] in app.config.ts',
			'3. Inspect component override contract: katlux_query({ query: "preset:KButton" })',
			'4. Scaffold single component override only if altering DOM: katlux_scaffold({ kind: "preset-component", component: "KButton", presetName: "my-brand" })'
		],
		contractsCount: Object.keys(contracts).length,
		availableTopics: [...PRESET_TOPICS, '<ComponentName>']
	}
}

function buildCascadePayload() {
	return {
		topic: 'cascade',
		title: 'Stacked Priority Cascade & Runtime Switching',
		summary:
			'activePreset (in app.config.ts for Nuxt or createKatlux() for standalone Vue 3) accepts either a single preset string or a priority array where the leftmost preset has highest precedence and default is always the final fallback.',
		rules: [
			'Leftmost Wins: For activePreset: ["cyber-brand", "modern"], Katlux checks cyber-brand -> modern -> default per component.',
			'Per-Component Granularity: Unoverridden components in cyber-brand transparently fall back to modern, and anything missing in modern falls back to default.',
			'CSS Cascade Scoping: Scope variables with [data-preset~="<name>"] and avoid !important so runtime switching cleanly updates active tokens.',
			'Container Remounting Contract: Swapping CSS tokens causes zero unmounting. Switching to a preset that overrides a structural container (KLayout, KPanel, KGrid) swaps :is="presetComponent", unmounting and remounting its slotted VNode subtree; persist cross-theme UI state in Pinia, useState() (Nuxt), or URL query params.',
			'Programmatic Registration: Use registerPresetComponents(presetName, loaders) or pass preset descriptors via createKatlux({ presets: [...] }) for standalone Vue 3 / SaaS multi-tenancy.'
		],
		examples: {
			appConfig: `export default defineAppConfig({\n  katluxToolkit: {\n    presetList: [\n      { name: 'Default', value: 'default' },\n      { name: 'Modern', value: 'modern' },\n      { name: 'Dark over Modern', value: ['dark', 'modern'] }\n    ],\n    activePreset: ['dark', 'modern']\n  }\n})`,
			vueMain: `import { createKatlux } from '@katlux/toolkit/vue'\nimport modern from '@katlux/preset-modern/vue'\nimport dark from '@katlux/preset-dark/vue'\n\napp.use(createKatlux({\n  presets: [modern(), dark()],\n  katluxToolkit: { activePreset: ['dark', 'modern'] }\n}))`,
			runtimeSwitch: `// Cross-framework (works identically in Vue 3 CSR and Nuxt SSR/CSR)\nconst { activePreset, presetList, setPreset } = useKatluxPreset()\nsetPreset(['dark', 'modern'])`,
			programmaticRegister: `import { registerPresetComponents } from '@katlux/toolkit'\nregisterPresetComponents('tenantAcme', {\n  './components/KButton/KButton.vue': () => import('./AcmeButton.vue')\n})`
		}
	}
}

function buildCreateWorkflowPayload() {
	return {
		topic: 'create',
		title: 'Zero-Copy Custom Preset Creation Workflow',
		summary:
			'Create custom presets with zero file duplication from base presets. Start token-only and add individual component overrides only when changing DOM structure.',
		rules: [
			'Zero-Copy Rule (--base): NEVER copy files, CSS variables, or component templates from the base preset into your custom preset directory. Inheritance is resolved automatically via activePreset: ["<name>", "<base>"].',
			'Folder Structure: Standard apps use presets/<name>/ (or app/presets/<name>/ in Nuxt 4 layout, src/presets/<name>/ in Vite/Vue 3) containing assets/css-variables.scss and optional components/<Component>/<Component>.vue.',
			'Case-Sensitive Component Paths: Component folder and file name must match the component symbol exactly (e.g. presets/my-brand/components/KButton/KButton.vue).',
			'Data Components Rule: Custom KDatatable or KDataIterator overrides must consume useVirtualDataset from #toolkit/composables/useVirtualDataset instead of duplicating virtual scroll/cache math.',
			'Validation Gate: Run katlux_validate_code on custom preset SFCs to verify prop, emit, slot, and token compliance against preset-contracts.manifest.json.'
		],
		commands: [
			'npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern',
			'npx @katlux/toolkit@alpha create-preset cyber-brand   # falls back directly to default'
		],
		mcpTools: [
			'katlux_scaffold({ kind: "preset", name: "cyber-brand", base: "modern" })',
			'katlux_query({ query: "preset:KButton" })',
			'katlux_scaffold({ kind: "preset-component", component: "KButton", presetName: "cyber-brand", format: "pug", writeToDisk: true })',
			'katlux_validate_code({ filePath: "presets/cyber-brand/components/KButton/KButton.vue" })'
		],
		folderStructure: [
			'presets/cyber-brand/',
			'├── assets/',
			'│   └── css-variables.scss   # Scoped with [data-preset~="cyber-brand"]',
			'└── components/              # Optional; add only components with custom DOM',
			'    └── KButton/',
			'        └── KButton.vue'
		]
	}
}

function formatContractPayload(
	contract: IPresetContractManifestEntry,
	filter?: string
): Record<string, unknown> {
	const filterLower = filter?.trim().toLowerCase()
	const notes = COMPONENT_INTEGRATION_NOTES[contract.name] || []

	const base = {
		topic: 'contract',
		component: contract.name,
		targetPath: `presets/<presetName>/components/${contract.name}/${contract.name}.vue`,
		rootTag: contract.rootTag,
		rootClass: contract.rootClass,
		defaults: contract.defaults,
		integrationNotes: notes,
		scaffoldHint: `katlux_scaffold({ kind: "preset-component", component: "${contract.name}", presetName: "<presetName>" })`
	}

	if (!filterLower) {
		return {
			...base,
			props: contract.props,
			emits: contract.emits,
			slots: contract.slots,
			typeImports: contract.typeImports
		}
	}

	if (filterLower === 'props') {
		return { ...base, filter: 'props', props: contract.props }
	}
	if (filterLower === 'emits' || filterLower === 'events') {
		return { ...base, filter: 'emits', emits: contract.emits }
	}
	if (filterLower === 'slots') {
		return { ...base, filter: 'slots', slots: contract.slots }
	}
	if (filterLower === 'imports' || filterLower === 'types') {
		return { ...base, filter: 'imports', typeImports: contract.typeImports }
	}

	return {
		...base,
		filter: filter?.trim(),
		props: contract.props.filter(
			p => p.name.toLowerCase().includes(filterLower) || p.type.toLowerCase().includes(filterLower)
		),
		emits: contract.emits.filter(
			e => e.name.toLowerCase().includes(filterLower) || e.signature.toLowerCase().includes(filterLower)
		),
		slots: contract.slots.filter(s => s.toLowerCase().includes(filterLower)),
		typeImports: contract.typeImports.filter(i => i.toLowerCase().includes(filterLower))
	}
}

/**
 * Resolves `preset:<target>` queries for preset architecture, built-in presets,
 * priority cascade rules, zero-copy creation workflow, and per-component override contracts.
 */
export function handleGetPreset(args: IGetPresetArgs): IMcpToolResult {
	const contracts = presetContractsData as unknown as Record<string, IPresetContractManifestEntry>
	const rawTarget = (args.target || '').trim()
	const lower = rawTarget.toLowerCase()
	const aliased = TOPIC_ALIASES[lower]

	if (aliased === 'overview') {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(buildOverviewPayload(contracts), null, 2) }]
		}
	}

	if (aliased === 'builtin') {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							topic: 'builtin',
							title: 'Built-in Katlux Presets',
							presets: Object.values(BUILTIN_PRESETS)
						},
						null,
						2
					)
				}
			]
		}
	}

	if (aliased === 'default' || aliased === 'modern' || aliased === 'dark') {
		const spec = BUILTIN_PRESETS[aliased]
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							topic: 'builtin-preset',
							...spec,
							cascadeNote:
								aliased === 'dark'
									? 'Because @katlux/preset-dark is token-only, stack activePreset: ["dark", "modern"] to combine dark palette tokens with modern component templates.'
									: 'Use activePreset: ["<custom-preset>", "' + aliased + '"] to extend without copying files.'
						},
						null,
						2
					)
				}
			]
		}
	}

	if (aliased === 'cascade') {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(buildCascadePayload(), null, 2) }]
		}
	}

	if (aliased === 'create') {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(buildCreateWorkflowPayload(), null, 2) }]
		}
	}

	if (aliased === 'contracts') {
		const filterLower = args.filter?.trim().toLowerCase()
		let items = Object.values(contracts).map(c => ({
			name: c.name,
			rootTag: c.rootTag,
			rootClass: c.rootClass,
			propsCount: c.props.length,
			emitsCount: c.emits.length,
			slotsCount: c.slots.length,
			slots: c.slots
		}))
		if (filterLower) {
			items = items.filter(
				c =>
					c.name.toLowerCase().includes(filterLower) ||
					c.rootTag.toLowerCase().includes(filterLower) ||
					c.slots.some(s => s.toLowerCase().includes(filterLower))
			)
		}
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							topic: 'contracts',
							count: items.length,
							filter: args.filter?.trim() || undefined,
							contracts: items,
							hint: 'Query preset:<ComponentName> (e.g. preset:KButton) for full typed props, defaults, emits, slots, and typeImports.'
						},
						null,
						2
					)
				}
			]
		}
	}

	// Per-component contract resolution (exact, K-prefixed, or substring)
	const contractKeys = Object.keys(contracts)
	const exactKey =
		contractKeys.find(k => k.toLowerCase() === lower) ||
		contractKeys.find(k => k.toLowerCase() === `k${lower}`)

	if (exactKey) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(formatContractPayload(contracts[exactKey], args.filter), null, 2)
				}
			]
		}
	}

	const partialKeys = contractKeys.filter(k => k.toLowerCase().includes(lower))
	if (partialKeys.length === 1) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(formatContractPayload(contracts[partialKeys[0]], args.filter), null, 2)
				}
			]
		}
	}

	if (partialKeys.length > 1) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							topic: 'contract-matches',
							query: rawTarget,
							matches: partialKeys.map(k => ({
								name: contracts[k].name,
								rootTag: contracts[k].rootTag,
								propsCount: contracts[k].props.length,
								emitsCount: contracts[k].emits.length,
								slotsCount: contracts[k].slots.length
							})),
							hint: `Multiple preset contracts matched "${rawTarget}". Re-query with the exact component name (e.g. preset:${partialKeys[0]}).`
						},
						null,
						2
					)
				}
			]
		}
	}

	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `Preset target "${args.target}" not found. Supported targets: ${PRESET_TOPICS.join(', ')}, or any component override contract (e.g. KButton, KDatatable, KModal, KLayout).`
			}
		]
	}
}
