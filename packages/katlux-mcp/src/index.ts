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
							cwd: {
								type: 'string',
								description:
									"Target working directory / project root path (defaults to process.cwd())"
							}
						}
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
					}
				},
				{
					name: 'katlux_inspect_project',
					description:
						"Project introspection and cross-stack architectural inspection tool for Nuxt/Vue projects using Katlux. Analyzes pages, custom components, Katlux K* components, data providers, server API routes, and stylings. Call this tool before running grep or reading multiple project files to save context tokens and avoid hallucinations. Scopes: 'overview' (default, compact summary of packages, counts, index RAM), 'stats' (full diagnostic report of memory, timing, skipped files, and graph), 'components' (Vue SFC templates, props, slots, events, styles), 'providers' (C*DataProvider instances, options, API route linking), 'slice' (bidirectional cross-stack traversal for a target page, component, provider, or route).",
					inputSchema: {
						type: 'object',
						properties: {
							scope: {
								type: 'string',
								enum: ['overview', 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice'],
								description:
									"Inspection scope: 'overview' (default), 'stats', 'components', 'providers', 'presets', 'types', 'sql', or 'slice'",
								default: 'overview'
							},
							target: {
								type: 'string',
								description:
									"Target identifier, entity, component name (e.g. 'KDatatable'), CSS class/token, route, or relative file path. Required for scope='slice'."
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
									"If true (with target), appends the last 3 git commits for matched files and lists linked todo/ tasks. Default: false.",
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
export { handleInspectProject, inspectProjectSchema, truncateAtLineBoundary, MAX_TEXT_CHARS } from './tools/inspectProject.js'
export { detectScaffoldKind } from './tools/scaffold/index.js'
export { formatCompactQuery } from './tools/formatters/compactQueryFormatter.js'
