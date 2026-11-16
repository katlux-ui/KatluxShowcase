import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import pkg from '../package.json' with { type: 'json' }

import { getComponentSchema, handleGetComponent } from './tools/getComponent.js'
import { listComponentsSchema, handleListComponents } from './tools/listComponents.js'
import { getProviderSchema, handleGetProvider } from './tools/getProvider.js'
import { listIconsSchema, handleListIcons } from './tools/listIcons.js'
import { getTokensSchema, handleGetTokens } from './tools/getTokens.js'
import {
	scaffoldSchema,
	handleScaffold,
	scaffoldComponentSchema,
	handleScaffoldComponent,
	scaffoldProviderSchema,
	handleScaffoldProvider
} from './tools/scaffold.js'
import { validateCodeSchema, handleValidateCode } from './tools/validateCode.js'
import { lookupPropSchema, handleLookupProp } from './tools/lookupProp.js'
import { getEncryptionSchema, handleGetEncryption } from './tools/getEncryption.js'
import { getTypeSchema, handleGetType } from './tools/getType.js'
import { createPresetSchema, handleCreatePreset } from './tools/createPreset.js'
import { scaffoldPresetComponentSchema, handleScaffoldPresetComponent } from './tools/scaffoldPresetComponent.js'
import { batchSchema, handleBatch } from './tools/batch.js'
import { querySchema, handleQuery } from './tools/query.js'
import { inspectProjectSchema, handleInspectProject } from './tools/inspectProject.js'
import type {
	IGetComponentArgs,
	IListComponentsArgs,
	IGetProviderArgs,
	IListIconsArgs,
	IGetTokensArgs,
	IScaffoldOptions,
	IUnifiedScaffoldOptions,
	IScaffoldComponentOptions,
	IScaffoldPresetComponentOptions,
	IScaffoldProviderOptions,
	IValidateCodeArgs,
	ICreatePresetOptions,
	ILookupPropArgs,
	IGetEncryptionOptions,
	IGetTypeOptions,
	IKatluxBatchArgs,
	IKatluxQueryArgs,
	IInspectProjectArgs
} from './types.js'

export function createServer() {
	const server = new Server(
		{
			name: 'katlux-mcp',
			version: pkg.version
		},
		{
			capabilities: {
				tools: {}
			}
		}
	)

	// Register tools list
	server.setRequestHandler(ListToolsRequestSchema, async () => {
		return {
			tools: [
				{
					name: 'katlux_query',
					description:
						"Polymorphic inspection tool for Katlux UI toolkit. Consolidates type, component, prop, provider, design token, SVG icon, and encryption lookups into a single high-efficiency query. Supports prefixes: 'type:<Name>' (e.g. 'type:IDataFilter', 'type:ECacheStrategy'), 'component:<Name>' (e.g. 'component:KDatatable', 'component:KModal'), 'prop:<Comp>.<Prop>' (e.g. 'prop:KDatatable.virtualScroll'), 'provider:<Name>' (e.g. 'provider:CAPIFlatServerDataProvider'), 'token:<Category>' (e.g. 'token:color'), 'icon:<Name>' (e.g. 'icon:arrow', 'icon:all'), 'crypto:<Topic>' (e.g. 'crypto:overview', 'crypto:symmetric'). Plain queries without prefix (e.g. 'IDataFilter', 'KDatatable', 'CAPIFlatServerDataProvider') are automatically resolved by smart domain matching. Returns lossless compact TypeScript-style text by default (saving ~35-40% tokens) or raw JSON when format='json'.",
					inputSchema: {
						type: 'object',
						properties: {
							query: {
								type: 'string',
								description:
									"Domain-prefixed query string or keyword to inspect. Supported prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain names without prefix are auto-resolved."
							},
							filter: {
								type: 'string',
								description:
									"Optional filter or sub-section to narrow down results: for components (filters props, slots, or events), for encryption ('reference', 'examples', 'instructions'), or for types (category filter)."
							},
							format: {
								type: 'string',
								enum: ['text', 'json'],
								description:
									"Output format: 'text' (default, compact lossless TypeScript-style format saving ~35-40% tokens without losing any descriptions, types, or defaults) or 'json' (raw JSON payload)",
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
						"Unified scaffolding generator for Katlux UI toolkit. Scaffolds atomic components (Pug/HTML), data and cipher providers, architectural page layouts, full visual presets, or preset component overrides. Use 'kind' to explicitly select target: 'component', 'provider', 'page', 'preset', or 'preset-component'. Auto-detected if omitted.",
					inputSchema: {
						type: 'object',
						properties: {
							kind: {
								type: 'string',
								enum: ['component', 'provider', 'page', 'preset', 'preset-component'],
								description:
									"Scaffolding target: 'component' (atomic component SFC), 'provider' (data or cipher provider instance), 'page' (composite architectural page block or layout), 'preset' (new visual theme preset folder structure), 'preset-component' (preset atomic component override contract). Auto-detected if omitted based on arguments."
							},
							component: {
								type: 'string',
								description:
									"Component name for 'component' or 'preset-component' scaffolding (e.g. 'KDatatable', 'KButton', 'KModal', 'KGantt', 'KCombobox', 'KDatePicker')"
							},
							provider: {
								type: 'string',
								description:
									"Provider class name for 'provider' scaffolding (e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider', 'RequestProvider', 'CWebCryptoEncryptionProvider', 'CTreeClientDataProvider')"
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
								description:
									"Architectural pattern template to generate for 'page' scaffolding (alias 'pattern' is also accepted as fallback)"
							},
							entityName: {
								type: 'string',
								description:
									"Singular name of entity for model/route naming conventions (e.g. 'Customer', 'Invoice', 'Product', 'User')"
							},
							variant: {
								type: 'string',
								description:
									"Optional pattern variant for component scaffolding (e.g. 'default', 'virtual', 'remote-search', 'range-mode', 'custom-cells')"
							},
							features: {
								type: 'array',
								items: {
									type: 'string',
									enum: ['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']
								},
								description:
									"Enabled feature presets for provider scaffolding (e.g. ['caching', 'encryption', 'pagination'])"
							},
							name: {
								type: 'string',
								description:
									"Name of the new preset in kebab-case for 'preset' scaffolding (e.g. 'cyber-brand', 'my-theme')"
							},
							base: {
								type: 'string',
								description:
									"Base preset to inherit from with zero-copy fallback for 'preset' scaffolding (e.g. 'modern', 'dark')"
							},
							presetName: {
								type: 'string',
								description:
									"Target preset name in kebab-case for 'preset-component' scaffolding (e.g. 'cyber-brand', 'my-theme')"
							},
							useServerProvider: {
								type: 'boolean',
								description:
									"Use server-side CAPIFlatServerDataProvider vs client-side CFlatClientDataProvider for 'page' scaffolding",
								default: true
							},
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description:
									"Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)",
								default: 'minimal'
							},
							writeToDisk: {
								type: 'boolean',
								description:
									"If true, writes the generated component SFC to presets/<presetName>/components/<Component>/<Component>.vue for 'preset-component' scaffolding",
								default: false
							},
							withTest: {
								type: 'boolean',
								description:
									"If true, returns companion Vitest test snippet in the response payload for 'preset-component' scaffolding",
								default: false
							},
							targetDir: {
								type: 'string',
								description: "Target presets parent directory for 'preset' scaffolding (defaults to '<cwd>/presets')"
							},
							targetPresetDir: {
								type: 'string',
								description: "Target preset directory path override for 'preset-component' scaffolding"
							},
							previewOnly: {
								type: 'boolean',
								description:
									"If true for 'preset' scaffolding, previews generated preset files without writing to disk",
								default: false
							},
							addScripts: {
								type: 'boolean',
								description:
									"Opt-in for 'preset' scaffolding: if true, merges typecheck scripts into the target package.json (default: false)",
								default: false
							},
							cwd: {
								type: 'string',
								description:
									"Target working directory / project root path (defaults to process.cwd())"
							}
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
							code: {
								type: 'string',
								description: 'Pug template or Vue single-file component code to validate (mutually exclusive with filePath)'
							},
							filePath: {
								type: 'string',
								description: 'Relative path to a file within the workspace to validate (mutually exclusive with code)'
							},
							cwd: {
								type: 'string',
								description: 'Root directory of the workspace (defaults to process.cwd())'
							},
							format: {
								type: 'string',
								enum: ['compact', 'json'],
								description: 'Output format: "compact" (default for filePath) or "json" (default for raw code)'
							}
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
					name: 'katlux_batch',
					description: 'Executes multiple Katlux MCP tool calls in a single round-trip (e.g. query + scaffold + validate_code) to minimize conversation turns and reduce context token ingestion.',
					inputSchema: {
						type: 'object',
						properties: {
							calls: {
								type: 'array',
								items: {
									type: 'object',
									properties: {
										tool: {
											type: 'string',
											enum: [
												'katlux_query',
												'katlux_scaffold',
												'katlux_inspect_project',
												'katlux_get_type',
												'katlux_get_component',
												'katlux_lookup_prop',
												'katlux_get_provider',
												'katlux_get_tokens',
												'katlux_list_icons',
												'katlux_scaffold_component',
												'katlux_scaffold_preset_component',
												'katlux_scaffold_provider',
												'katlux_create_preset',
												'katlux_validate_code'
											],
											description: 'Target tool to invoke'
										},
										args: {
											type: 'object',
											description: 'Arguments payload for the target tool'
										}
									},
									required: ['tool', 'args']
								},
								description: 'List of tool calls to execute sequentially in memory'
							}
						},
						required: ['calls']
					},
					annotations: {
						title: 'Batch Execute Katlux Tools',
						readOnlyHint: false,
						destructiveHint: false,
						idempotentHint: false,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_inspect_project',
					description:
						"Project introspection and cross-stack architectural inspection tool for Nuxt/Vue projects using Katlux. Analyzes pages, custom components, Katlux K* components, data providers, server API routes, and stylings. Call this tool before running grep or reading multiple project files to save context tokens and avoid hallucinations. Scopes: 'overview' (default, compact summary of packages, counts, index RAM), 'stats' (full diagnostic report of memory, timing, skipped files, and graph), 'components' (Vue SFC templates, props, slots, events, styles), 'providers' (C*DataProvider instances, options, API route linking), 'slice' (bidirectional cross-stack traversal for a target page, component, provider, or route), 'diff' (semantic git diff & change-impact blast radius for working tree, staged, commit SHA/range, or symbol/file filter).",
					inputSchema: {
						type: 'object',
						properties: {
							scope: {
								type: 'string',
								enum: ['overview', 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice', 'diff'],
								description:
									"Inspection scope: 'overview' (default), 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice', or 'diff'",
								default: 'overview'
							},
							target: {
								type: 'string',
								description:
									"Target identifier, entity, component name (e.g. 'KDatatable'), CSS class/token, route, relative file path, or git ref/range ('staged', 'HEAD~1', 'main..HEAD', 'log:5', or symbol/file filter) for scope='diff'. Required for scope='slice'."
							},
							includeCode: {
								type: 'boolean',
								description:
									"If true (with target), appends exact source code snippet with line numbers (redacting sensitive keys) to save a read_file turn. Default: false.",
								default: false
							},
							includeGit: {
								type: 'boolean',
								description:
									"If true (with target), appends the last 3 git commits for matched files and lists linked issue keys or task annotations. Default: false.",
								default: false
							},
							limit: {
								type: 'number',
								description: 'Maximum items before truncation (default: bounded by ~800 tokens cap)'
							},
							offset: {
								type: 'number',
								description: 'Pagination offset index for list scopes (default: 0)',
								default: 0
							},
							format: {
								type: 'string',
								enum: ['text', 'json'],
								description:
									"Output format: 'text' (default, compact lossless text) or 'json' (programmatic)",
								default: 'text'
							},
							cwd: {
								type: 'string',
								description: 'Project root directory (defaults to process.cwd())'
							}
						}
					},
					annotations: {
						title: 'Inspect Nuxt/Katlux Workspace',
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
							name: { type: 'string', description: "Component name (e.g. 'KDatatable', 'KButton')" },
							filter: {
								type: 'string',
								enum: ['props', 'slots', 'events', 'all'],
								description: 'Optional section filter'
							}
						},
						required: ['name']
					},
					annotations: {
						title: 'Get Katlux Component (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_list_components',
					description: '[Deprecated: prefer katlux_query] List available Katlux K* components optionally filtered by category or search query.',
					inputSchema: {
						type: 'object',
						properties: {
							category: {
								type: 'string',
								enum: ['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'],
								description: 'Component category filter'
							},
							query: { type: 'string', description: 'Optional keyword search query' }
						}
					},
					annotations: {
						title: 'List Katlux Components (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_get_provider',
					description: "[Deprecated: prefer katlux_query with 'provider:<Name>'] Get constructor signature, methods, and usage examples for a Katlux data provider.",
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								type: 'string',
								description: "Provider class name (e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider')"
							}
						},
						required: ['name']
					},
					annotations: {
						title: 'Get Katlux Data Provider (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_list_icons',
					description: "[Deprecated: prefer katlux_query with 'icon:<Name>'] List built-in Katlux SVG icons optionally filtered by name or keyword.",
					inputSchema: {
						type: 'object',
						properties: {
							query: { type: 'string', description: 'Optional icon search query' }
						}
					},
					annotations: {
						title: 'List Katlux Icons (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_get_tokens',
					description: "[Deprecated: prefer katlux_query with 'token:<Category>'] Get Katlux CSS custom property design tokens by category.",
					inputSchema: {
						type: 'object',
						properties: {
							category: {
								type: 'string',
								enum: ['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other'],
								description: 'Token category filter'
							}
						}
					},
					annotations: {
						title: 'Get Katlux Design Tokens (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_lookup_prop',
					description: "[Deprecated: prefer katlux_query with 'prop:<Component>.<Prop>'] Look up the exact type, default value, and description of a specific component prop.",
					inputSchema: {
						type: 'object',
						properties: {
							component: { type: 'string', description: "Component name (e.g. 'KDatatable')" },
							prop: { type: 'string', description: "Prop name (e.g. 'virtualScroll')" }
						},
						required: ['component', 'prop']
					},
					annotations: {
						title: 'Lookup Katlux Prop (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_get_encryption',
					description: "[Deprecated: prefer katlux_query with 'crypto:<Topic>'] Get documentation and examples for Katlux WebCrypto / cipher providers.",
					inputSchema: {
						type: 'object',
						properties: {
							topic: { type: 'string', description: 'Encryption topic or provider name' },
							section: {
								type: 'string',
								enum: ['all', 'reference', 'examples', 'instructions'],
								description: 'Documentation section to return'
							},
							query: { type: 'string', description: 'Optional search query' }
						}
					},
					annotations: {
						title: 'Get Katlux Encryption Docs (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_get_type',
					description: "[Deprecated: prefer katlux_query with 'type:<Name>'] Look up TypeScript interfaces, enums, or type definitions from Katlux packages.",
					inputSchema: {
						type: 'object',
						properties: {
							name: {
								oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
								description: "Type name or array of type names (e.g. 'IDataFilter')"
							},
							category: {
								type: 'string',
								enum: ['providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all'],
								description: 'Optional package category filter'
							}
						},
						required: ['name']
					},
					annotations: {
						title: 'Get Katlux Type Definition (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_scaffold_component',
					description: "[Deprecated: prefer katlux_scaffold with kind='component'] Generate a Vue SFC snippet for a Katlux K* component (no disk writes).",
					inputSchema: {
						type: 'object',
						properties: {
							component: { type: 'string', description: "Component name (e.g. 'KDatatable', 'KButton')" },
							variant: { type: 'string', description: 'Optional pattern variant' },
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density: 'minimal' (default) or 'full'",
								default: 'minimal'
							}
						},
						required: ['component']
					},
					annotations: {
						title: 'Scaffold Component Snippet (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_scaffold_provider',
					description: "[Deprecated: prefer katlux_scaffold with kind='provider'] Generate TypeScript instantiation code for a Katlux data or encryption provider (no disk writes).",
					inputSchema: {
						type: 'object',
						properties: {
							provider: { type: 'string', description: "Provider class name (e.g. 'CAPIFlatServerDataProvider')" },
							entityName: { type: 'string', description: "Singular entity name (e.g. 'User')" },
							features: {
								type: 'array',
								items: {
									type: 'string',
									enum: ['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']
								},
								description: 'Enabled feature presets'
							},
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density: 'minimal' (default) or 'full'",
								default: 'minimal'
							}
						},
						required: ['provider']
					},
					annotations: {
						title: 'Scaffold Provider Code (Legacy)',
						readOnlyHint: true,
						destructiveHint: false,
						idempotentHint: true,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_create_preset',
					description: "[Deprecated: prefer katlux_scaffold with kind='preset'] Create a new Katlux theme preset folder structure on disk (or preview without writing when previewOnly=true).",
					inputSchema: {
						type: 'object',
						properties: {
							name: { type: 'string', description: "Preset name in kebab-case (e.g. 'cyber-brand')" },
							base: { type: 'string', description: "Base preset to inherit from (e.g. 'modern', 'dark')" },
							targetDir: { type: 'string', description: 'Target presets parent directory' },
							previewOnly: {
								type: 'boolean',
								description: 'If true, returns generated files without writing to disk',
								default: false
							},
							addScripts: {
								type: 'boolean',
								description: 'Opt-in: if true, adds typecheck scripts to target package.json (default: false)',
								default: false
							},
							cwd: { type: 'string', description: 'Project root directory (defaults to process.cwd())' }
						},
						required: ['name']
					},
					annotations: {
						title: 'Create Katlux Preset (Legacy)',
						readOnlyHint: false,
						destructiveHint: false,
						idempotentHint: false,
						openWorldHint: false
					}
				},
				{
					name: 'katlux_scaffold_preset_component',
					description: "[Deprecated: prefer katlux_scaffold with kind='preset-component'] Generate a preset component override contract, optionally writing the SFC to disk when writeToDisk=true.",
					inputSchema: {
						type: 'object',
						properties: {
							component: { type: 'string', description: "Component name (e.g. 'KButton', 'KDatatable')" },
							presetName: { type: 'string', description: 'Target preset name in kebab-case' },
							targetPresetDir: { type: 'string', description: 'Explicit preset directory override' },
							density: {
								type: 'string',
								enum: ['minimal', 'full'],
								description: "Scaffolding density: 'minimal' (default) or 'full'",
								default: 'minimal'
							},
							format: {
								type: 'string',
								enum: ['pug', 'html'],
								description: "Template syntax: 'pug' (default) or 'html'",
								default: 'pug'
							},
							writeToDisk: {
								type: 'boolean',
								description: 'If true, writes the generated SFC into the preset folder on disk',
								default: false
							},
							withTest: {
								type: 'boolean',
								description: 'If true, includes a companion Vitest snippet',
								default: false
							},
							cwd: { type: 'string', description: 'Project root directory (defaults to process.cwd())' }
						},
						required: ['component']
					},
					annotations: {
						title: 'Scaffold Preset Component (Legacy)',
						readOnlyHint: false,
						destructiveHint: false,
						idempotentHint: false,
						openWorldHint: false
					}
				}
			]
		}
	})

	// Dispatch tool executions
	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		const { name, arguments: args = {} } = request.params

		switch (name) {
			case 'katlux_inspect_project':
				return await handleInspectProject(args as unknown as IInspectProjectArgs)
			case 'katlux_query':
				return handleQuery(args as unknown as IKatluxQueryArgs)
			case 'katlux_get_component':
				return handleGetComponent(args as unknown as IGetComponentArgs)
			case 'katlux_list_components':
				return handleListComponents(args as unknown as IListComponentsArgs)
			case 'katlux_get_provider':
				return handleGetProvider(args as unknown as IGetProviderArgs)
			case 'katlux_list_icons':
				return handleListIcons(args as unknown as IListIconsArgs)
			case 'katlux_get_tokens':
				return handleGetTokens(args as unknown as IGetTokensArgs)
			case 'katlux_scaffold_component':
				return handleScaffoldComponent(args as unknown as IScaffoldComponentOptions)
			case 'katlux_scaffold_provider':
				return handleScaffoldProvider(args as unknown as IScaffoldProviderOptions)
			case 'katlux_scaffold':
				return handleScaffold(args as unknown as IUnifiedScaffoldOptions)
			case 'katlux_validate_code':
				return handleValidateCode(args as unknown as IValidateCodeArgs)
			case 'katlux_create_preset':
				return handleCreatePreset(args as unknown as ICreatePresetOptions)
			case 'katlux_scaffold_preset_component':
				return handleScaffoldPresetComponent(args as unknown as IScaffoldPresetComponentOptions)
			case 'katlux_lookup_prop':
				return handleLookupProp(args as unknown as ILookupPropArgs)
			case 'katlux_get_encryption':
				return handleGetEncryption(args as unknown as IGetEncryptionOptions)
			case 'katlux_get_type':
				return handleGetType(args as unknown as IGetTypeOptions)
			case 'katlux_batch':
				return await handleBatch(args as unknown as IKatluxBatchArgs)
			default:
				throw new Error(`Unknown tool: ${name}`)
		}
	})

	return server
}

import { schedulePrewarm } from './introspection/cache.js'

export async function startServer() {
	if (process.argv.includes('--stats')) {
		const res = await handleInspectProject({ scope: 'stats', cwd: process.cwd() })
		console.log(res.content?.[0]?.text || '')
		process.exit(0)
	}

	const server = createServer()
	const transport = new StdioServerTransport()
	await server.connect(transport)
	console.error('[katlux-mcp] Katlux MCP Server running on stdio')

	// Non-blocking background pre-warm on IDE / server startup (TASK-057-1)
	schedulePrewarm(process.cwd())
}

// Re-export tools and helpers
export * from './types.js'
export * from './introspection/index.js'
export {
	assertSafeWorkspace,
	assertInspectableRoot,
	safeReadFile,
	isDenylistedPath,
	hasProjectSignals,
	isDescendantOf,
	isKatluxWorkspace,
	fsSecurityHooks,
	SECRET_DENYLIST_PATTERNS
} from './utils/pathConfinement.js'
export { handleGetComponent } from './tools/getComponent.js'
export { handleListComponents } from './tools/listComponents.js'
export { handleGetProvider } from './tools/getProvider.js'
export { handleListIcons } from './tools/listIcons.js'
export { handleGetTokens } from './tools/getTokens.js'
export { handleScaffold, handleScaffoldComponent, handleScaffoldProvider } from './tools/scaffold.js'
export { handleScaffoldPresetComponent } from './tools/scaffoldPresetComponent.js'
export { handleValidateCode } from './tools/validateCode.js'
export { handleCreatePreset } from './tools/createPreset.js'
export { handleLookupProp } from './tools/lookupProp.js'
export { handleGetEncryption } from './tools/getEncryption.js'
export { handleGetType } from './tools/getType.js'
export { handleBatch } from './tools/batch.js'
export { handleQuery } from './tools/query.js'
export { handleInspectProject, inspectProjectSchema, truncateAtLineBoundary, MAX_TEXT_CHARS, runGit, getGitHistory } from './tools/inspectProject.js'
export { detectScaffoldKind } from './tools/scaffold/index.js'
export { formatCompactQuery } from './tools/formatters/compactQueryFormatter.js'
