import { resolveMcpMode, type IMcpPluginTool, type TMcpMode } from '@katlux/mcp-core'

export const KATLUX_HELPER_TOOLS: IMcpPluginTool[] = [
	{
		name: 'katlux_query',
		description:
			"Polymorphic inspection tool for Katlux UI toolkit. Consolidates type, component, prop, provider, composable, helper utility, preset architecture/contracts, project initialization, config, code/encryption migration guides, design token, SVG icon, and encryption lookups into a single high-efficiency query. Supports prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name|all>', 'composable:<Name|all>', 'helper:<Name|all>', 'preset:<Target|Component>', 'init:<Topic>', 'config:<Section>', 'migration:<code|encryption>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain queries without prefix are auto-resolved.",
		inputSchema: {
			type: 'object',
			properties: {
				query: {
					type: 'string',
					description:
						"Domain-prefixed query string or keyword to inspect. Supported prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name|all>', 'composable:<Name|all>', 'helper:<Name|all>', 'preset:<Target|Component>', 'init:<Topic>', 'config:<Section>', 'migration:<code|encryption>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'."
				},
				filter: {
					type: 'string',
					description:
						"Optional filter or sub-section to narrow down results: for components (filters props, slots, or events), for preset:contracts or preset:<Component> (filters contracts, props, emits, slots, or imports), for provider:all/composable:all/helper:all (filters by type, package, or keyword), for migration:code/encryption (filters by version, kind, symbol, or step), for encryption ('reference', 'examples', 'instructions'), or for types (category filter)."
				},
				format: {
					type: 'string',
					enum: ['text', 'json'],
					description: "Output format: 'text' (default compact lossless TypeScript-style) or 'json' (raw JSON payload)",
					default: 'text'
				}
			},
			required: ['query']
		},
		annotations: {
			title: 'Query Katlux Knowledge Base',
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_scaffold',
		description:
			"Unified scaffolding generator for Katlux UI toolkit. Scaffolds atomic components (Pug/HTML), data and cipher providers, architectural page layouts, full visual presets, or preset component overrides.",
		inputSchema: {
			type: 'object',
			properties: {
				kind: {
					type: 'string',
					enum: ['component', 'provider', 'page', 'preset', 'preset-component'],
					description: "Scaffolding target: 'component', 'provider', 'page', 'preset', or 'preset-component'."
				},
				component: {
					type: 'string',
					description: "Component name for 'component' or 'preset-component' scaffolding (e.g. 'KDatatable', 'KButton')"
				},
				provider: {
					type: 'string',
					description: "Provider class name for 'provider' scaffolding (e.g. 'CAPIFlatServerDataProvider')"
				},
				template: {
					type: 'string',
					enum: [
						'datatable-page',
						'form-with-validation',
						'tree-explorer',
						'chart-dashboard',
						'empty-page',
						'datatable-with-filters',
						'datatable-bulk-actions',
						'modal-crud-form',
						'tree-master-detail'
					],
					description: "Architectural pattern template to generate for 'page' scaffolding"
				},
				entityName: { type: 'string', description: "Singular entity name (e.g. 'Customer', 'Invoice')" },
				variant: { type: 'string', description: "Optional pattern variant for component scaffolding" },
				features: {
					type: 'array',
					items: {
						type: 'string',
						enum: ['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']
					},
					description: "Enabled feature presets for provider scaffolding"
				},
				name: { type: 'string', description: "Preset name in kebab-case for 'preset' scaffolding" },
				base: { type: 'string', description: "Base preset to inherit from (e.g. 'modern', 'dark')" },
				presetName: { type: 'string', description: "Target preset name for 'preset-component' scaffolding" },
				useServerProvider: { type: 'boolean', default: true },
				format: { type: 'string', enum: ['pug', 'html'], default: 'pug' },
				density: { type: 'string', enum: ['minimal', 'full'], default: 'minimal' },
				writeToDisk: { type: 'boolean', default: false },
				withTest: { type: 'boolean', default: false },
				targetDir: { type: 'string' },
				targetPresetDir: { type: 'string' },
				previewOnly: { type: 'boolean', default: false },
				addScripts: { type: 'boolean', default: false },
				cwd: { type: 'string' }
			}
		},
		annotations: {
			title: 'Scaffold Katlux Code & Presets',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: false,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_validate_code',
		description:
			'Self-correction linter. Validates Pug/Vue snippets or workspace files against Katlux component APIs and emits drop-in replacement fix hints for top-level Katlux imports, :rows/:items on DataProvider components, raw HTML template tags, hardcoded hex colors, wrong props, inline styles, preset contracts, and deprecated symbols.',
		inputSchema: {
			type: 'object',
			properties: {
				code: { type: 'string', description: 'Pug template or Vue SFC code to validate (mutually exclusive with filePath)' },
				filePath: { type: 'string', description: 'Relative workspace file path to validate (mutually exclusive with code)' },
				cwd: { type: 'string', description: 'Workspace root directory (defaults to process.cwd())' },
				format: { type: 'string', enum: ['compact', 'json'], description: 'Output format' }
			}
		},
		annotations: {
			title: 'Validate Katlux Code',
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	}
]

export const KATLUX_HELPER_LOCAL_TOOLS: IMcpPluginTool[] = [
	{
		name: 'katlux_query',
		description: 'Query Katlux components, props, types, providers, composables, tokens, icons, or presets.',
		inputSchema: {
			type: 'object',
			properties: {
				query: {
					type: 'string',
					description: 'Query e.g. component:KButton, type:IDataFilter, provider:all, token:color'
				},
				filter: {
					type: 'string',
					description: 'Filter props, slots, events, or category'
				}
			},
			required: ['query']
		},
		annotations: {
			title: 'Query Katlux Knowledge Base',
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_scaffold',
		description: 'Generate Katlux component, provider, page, or preset code.',
		inputSchema: {
			type: 'object',
			properties: {
				kind: {
					type: 'string',
					enum: ['component', 'provider', 'page', 'preset', 'preset-component'],
					description: 'Scaffold target'
				},
				component: {
					type: 'string',
					description: 'Component name (e.g. KDatatable)'
				},
				provider: {
					type: 'string',
					description: 'Provider class (e.g. CAPIFlatServerDataProvider)'
				},
				template: {
					type: 'string',
					enum: [
						'datatable-page',
						'form-with-validation',
						'tree-explorer',
						'chart-dashboard',
						'empty-page',
						'datatable-with-filters',
						'datatable-bulk-actions',
						'modal-crud-form',
						'tree-master-detail'
					],
					description: 'Page template'
				},
				entityName: { type: 'string', description: 'Entity name (e.g. Customer)' },
				features: {
					type: 'string',
					description: 'Comma-separated features (caching,encryption,pagination)'
				},
				name: { type: 'string', description: 'Preset name (kebab-case)' },
				format: { type: 'string', enum: ['pug', 'html'], description: 'Template syntax' },
				density: { type: 'string', enum: ['minimal', 'full'], description: 'Output density' }
			}
		},
		annotations: {
			title: 'Scaffold Katlux Code & Presets',
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: false,
			openWorldHint: false
		}
	},
	{
		name: 'katlux_validate_code',
		description: 'Validate Pug or Vue code against Katlux APIs.',
		inputSchema: {
			type: 'object',
			properties: {
				code: { type: 'string', description: 'Pug or Vue code to validate' },
				filePath: { type: 'string', description: 'Relative file path to validate' }
			}
		},
		annotations: {
			title: 'Validate Katlux Code',
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false
		}
	}
]

export function getHelperTools(mode: TMcpMode = resolveMcpMode()): IMcpPluginTool[] {
	return mode === 'local' ? KATLUX_HELPER_LOCAL_TOOLS : KATLUX_HELPER_TOOLS
}

