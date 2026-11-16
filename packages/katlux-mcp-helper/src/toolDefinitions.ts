import type { IMcpPluginTool } from '@katlux/mcp-core'

export const KATLUX_HELPER_TOOLS: IMcpPluginTool[] = [
	{
		name: 'katlux_query',
		description:
			"Polymorphic inspection tool for Katlux UI toolkit. Consolidates type, component, prop, provider, design token, SVG icon, and encryption lookups into a single high-efficiency query. Supports prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain queries without prefix are auto-resolved.",
		inputSchema: {
			type: 'object',
			properties: {
				query: {
					type: 'string',
					description:
						"Domain-prefixed query string or keyword to inspect. Supported prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'."
				},
				filter: {
					type: 'string',
					description:
						"Optional filter or sub-section to narrow down results: for components (filters props, slots, or events), for encryption ('reference', 'examples', 'instructions'), or for types (category filter)."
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
			'Self-correction linter. Validates Pug/Vue snippets or workspace files against Katlux component APIs, checking for wrong props, missing data providers, hardcoded hex colors, inline styles, preset contracts, and deprecated symbols.',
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
	},
	{
		name: 'katlux_get_component',
		description: "[Deprecated: prefer katlux_query with 'component:<Name>'] Get props, slots, events, and usage documentation for a single Katlux K* component.",
		inputSchema: {
			type: 'object',
			properties: {
				name: { type: 'string' },
				filter: { type: 'string', enum: ['props', 'slots', 'events', 'all'] }
			},
			required: ['name']
		},
		annotations: { title: 'Get Katlux Component (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_list_components',
		description: '[Deprecated: prefer katlux_query] List available Katlux K* components optionally filtered by category or search query.',
		inputSchema: {
			type: 'object',
			properties: {
				category: { type: 'string', enum: ['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'] },
				query: { type: 'string' }
			}
		},
		annotations: { title: 'List Katlux Components (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_get_provider',
		description: "[Deprecated: prefer katlux_query with 'provider:<Name>'] Get constructor signature, methods, and usage examples for a Katlux data provider.",
		inputSchema: {
			type: 'object',
			properties: { name: { type: 'string' } },
			required: ['name']
		},
		annotations: { title: 'Get Katlux Data Provider (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_list_icons',
		description: "[Deprecated: prefer katlux_query with 'icon:<Name>'] List built-in Katlux SVG icons optionally filtered by name or keyword.",
		inputSchema: {
			type: 'object',
			properties: { query: { type: 'string' } }
		},
		annotations: { title: 'List Katlux Icons (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_get_tokens',
		description: "[Deprecated: prefer katlux_query with 'token:<Category>'] Get Katlux CSS custom property design tokens by category.",
		inputSchema: {
			type: 'object',
			properties: {
				category: { type: 'string', enum: ['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other'] }
			}
		},
		annotations: { title: 'Get Katlux Design Tokens (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_lookup_prop',
		description: "[Deprecated: prefer katlux_query with 'prop:<Component>.<Prop>'] Look up the exact type, default value, and description of a specific component prop.",
		inputSchema: {
			type: 'object',
			properties: { component: { type: 'string' }, prop: { type: 'string' } },
			required: ['component', 'prop']
		},
		annotations: { title: 'Lookup Katlux Prop (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_get_encryption',
		description: "[Deprecated: prefer katlux_query with 'crypto:<Topic>'] Get documentation and examples for Katlux WebCrypto / cipher providers.",
		inputSchema: {
			type: 'object',
			properties: {
				topic: { type: 'string' },
				section: { type: 'string', enum: ['all', 'reference', 'examples', 'instructions'] },
				query: { type: 'string' }
			}
		},
		annotations: { title: 'Get Katlux Encryption Docs (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_get_type',
		description: "[Deprecated: prefer katlux_query with 'type:<Name>'] Look up TypeScript interfaces, enums, or type definitions from Katlux packages.",
		inputSchema: {
			type: 'object',
			properties: {
				name: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
				category: { type: 'string', enum: ['providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all'] }
			},
			required: ['name']
		},
		annotations: { title: 'Get Katlux Type Definition (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_scaffold_component',
		description: "[Deprecated: prefer katlux_scaffold with kind='component'] Generate a Vue SFC snippet for a Katlux K* component.",
		inputSchema: {
			type: 'object',
			properties: {
				component: { type: 'string' },
				variant: { type: 'string' },
				format: { type: 'string', enum: ['pug', 'html'], default: 'pug' },
				density: { type: 'string', enum: ['minimal', 'full'], default: 'minimal' }
			},
			required: ['component']
		},
		annotations: { title: 'Scaffold Component Snippet (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_scaffold_provider',
		description: "[Deprecated: prefer katlux_scaffold with kind='provider'] Generate TypeScript instantiation code for a Katlux data or encryption provider.",
		inputSchema: {
			type: 'object',
			properties: {
				provider: { type: 'string' },
				entityName: { type: 'string' },
				features: { type: 'array', items: { type: 'string', enum: ['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch'] } },
				density: { type: 'string', enum: ['minimal', 'full'], default: 'minimal' }
			},
			required: ['provider']
		},
		annotations: { title: 'Scaffold Provider Code (Legacy)', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
	},
	{
		name: 'katlux_create_preset',
		description: "[Deprecated: prefer katlux_scaffold with kind='preset'] Create a new Katlux theme preset folder structure on disk.",
		inputSchema: {
			type: 'object',
			properties: {
				name: { type: 'string' },
				base: { type: 'string' },
				targetDir: { type: 'string' },
				previewOnly: { type: 'boolean', default: false },
				addScripts: { type: 'boolean', default: false },
				cwd: { type: 'string' }
			},
			required: ['name']
		},
		annotations: { title: 'Create Katlux Preset (Legacy)', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
	},
	{
		name: 'katlux_scaffold_preset_component',
		description: "[Deprecated: prefer katlux_scaffold with kind='preset-component'] Generate a preset component override contract.",
		inputSchema: {
			type: 'object',
			properties: {
				component: { type: 'string' },
				presetName: { type: 'string' },
				targetPresetDir: { type: 'string' },
				density: { type: 'string', enum: ['minimal', 'full'], default: 'minimal' },
				format: { type: 'string', enum: ['pug', 'html'], default: 'pug' },
				writeToDisk: { type: 'boolean', default: false },
				withTest: { type: 'boolean', default: false },
				cwd: { type: 'string' }
			},
			required: ['component']
		},
		annotations: { title: 'Scaffold Preset Component (Legacy)', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
	}
]

